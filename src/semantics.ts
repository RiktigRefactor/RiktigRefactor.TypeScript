import ts from "typescript";
import type { Workspace } from "./workspace.js";
import { forEachDescendant } from "./syntax.js";

export interface NamedSite {
    name: string;
    site: { fileName: string; start: number; end: number };
}

/**
 * The outermost expression that denotes what the node denotes:
 * parentheses and type assertions around a reference leave it a reference, which can be assigned or called as a method.
 */
export function skipParenthesesUpward(node: ts.Node): ts.Node {
    while (isParenthesesOrTypeAssertion(node.parent) && node.parent.expression === node) node = node.parent;
    return node;
}

/** The expression inside any parentheses and type assertions, which denotes what they denote. */
export function skipParenthesesDownward(expression: ts.Expression): ts.Expression {
    while (isParenthesesOrTypeAssertion(expression)) expression = expression.expression;
    return expression;
}

export function isParenthesesOrTypeAssertion(
    node: ts.Node,
): node is
    ts.ParenthesizedExpression | ts.NonNullExpression | ts.AsExpression | ts.SatisfiesExpression | ts.TypeAssertion {
    return (
        ts.isParenthesizedExpression(node) ||
        ts.isNonNullExpression(node) ||
        ts.isAsExpression(node) ||
        ts.isSatisfiesExpression(node) ||
        ts.isTypeAssertionExpression(node)
    );
}

/**
 * Member names that the JavaScript runtime or common protocols look up by spelling,
 * so renaming a member to or from one changes behavior without changing any binding.
 */
export const runtimeProtocolNames = new Set([
    "constructor",
    "prototype",
    "__proto__",
    "toString",
    "toLocaleString",
    "valueOf",
    "toJSON",
    "then",
    "catch",
    "finally",
    "next",
    "return",
    "throw",
    "done",
    "value",
    "length",
    "name",
    "message",
    "stack",
    "cause",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "call",
    "apply",
    "bind",
    "get",
    "set",
    "has",
    "size",
    "handleEvent",
]);

/** A property access by name on a value whose type doesn't resolve it, such as `any`. */
export function findDynamicMemberAccesses(
    program: ts.Program,
    workspace: Workspace,
    checker: ts.TypeChecker,
    names: readonly string[],
    matches: (nameNode: ts.Node) => boolean = () => true,
): (NamedSite & { nameNode: ts.Node })[] {
    const sites: (NamedSite & { nameNode: ts.Node })[] = [];
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        forEachDescendant(sourceFile, (node) => {
            for (const { name, nameNode, object } of membersTakenAt(node)) {
                if (!names.includes(name) || !matches(nameNode)) continue;
                const type = typeOfObject(checker, object);
                if (!type || isUntypedObject(type) || isMissingMember(checker, type, name))
                    sites.push({ name, nameNode, site: siteOf(sourceFile, nameNode) });
            }
        });
    }
    return sites;
}

/** The names by which the node takes members from an object, and the node that has the object's type. */
function membersTakenAt(node: ts.Node): { name: string; nameNode: ts.Node; object: ts.Node }[] {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.name))
        return [{ name: node.name.text, nameNode: node.name, object: node.expression }];
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression))
        return [{ name: node.argumentExpression.text, nameNode: node.argumentExpression, object: node.expression }];
    let keys: (ts.Node | undefined)[] = [];
    if (ts.isObjectBindingPattern(node)) keys = node.elements.map(({ propertyName, name }) => propertyName ?? name);
    // `({ total } = order)`
    else if (ts.isObjectLiteralExpression(node) && isDestructuringTarget(node))
        keys = node.properties.map((property) => property.name);
    return keys
        .filter((key) => key !== undefined)
        .filter((key) => ts.isIdentifier(key) || ts.isStringLiteral(key))
        .map((key) => ({ name: key.text, nameNode: key, object: node }));
}

/** The type of an object that members are taken from; for the pattern of an assignment, of what is assigned if known. */
export function typeOfObject(checker: ts.TypeChecker, object: ts.Node): ts.Type | undefined {
    if (!ts.isObjectLiteralExpression(object) || !isDestructuringTarget(object))
        return checker.getTypeAtLocation(object);
    const outer = skipParenthesesUpward(object);
    const { parent } = outer;
    if (ts.isBinaryExpression(parent) && parent.left === outer) return checker.getTypeAtLocation(parent.right);
    if (!ts.isPropertyAssignment(parent) || !ts.isIdentifier(parent.name)) return undefined;
    const member = typeOfObject(checker, parent.parent)?.getProperty(parent.name.text);
    return member && checker.getTypeOfSymbol(member);
}

/** An access that is an error, also where the workspace does not show it, such as in JavaScript. */
function isMissingMember(checker: ts.TypeChecker, type: ts.Type, name: string): boolean {
    const apparent = checker.getApparentType(checker.getNonNullableType(type));
    if (apparent.flags & ts.TypeFlags.Never) return false;
    const parts = apparent.isUnion() ? apparent.types : [apparent];
    return parts.some((part) => {
        const object = checker.getApparentType(part);
        return !checker.getPropertyOfType(object, name) && !object.getStringIndexType();
    });
}

export function findDynamicMemberAccess(
    program: ts.Program,
    workspace: Workspace,
    checker: ts.TypeChecker,
    names: readonly string[],
): NamedSite | undefined {
    return findDynamicMemberAccesses(program, workspace, checker, names)[0];
}

export function isUntypedObject(type: ts.Type): boolean {
    return (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0;
}

export function siteOf(sourceFile: ts.SourceFile, node: ts.Node) {
    return { fileName: sourceFile.fileName, start: node.getStart(sourceFile), end: node.end };
}

export function isSubtypeByHeritage(checker: ts.TypeChecker, type: ts.Type, ancestor: ts.Type): boolean {
    const seen = new Set<ts.Type>();
    const visit = (current: ts.Type): boolean => {
        if (seen.has(current)) return false;
        seen.add(current);
        if (current === ancestor || current.symbol === ancestor.symbol) return true;
        const target = (current as ts.TypeReference).target ?? current;
        if (
            !(target.flags & ts.TypeFlags.Object) ||
            !((target as ts.ObjectType).objectFlags & ts.ObjectFlags.ClassOrInterface)
        )
            return false;
        const bases = checker.getBaseTypes(target);
        const implemented = implementedTypes(checker, target);
        return [...bases, ...implemented].some(visit);
    };
    return visit(type);
}

export function implementedTypes(checker: ts.TypeChecker, type: ts.Type): ts.Type[] {
    const result: ts.Type[] = [];
    for (const declaration of type.symbol?.declarations ?? []) {
        if (!ts.isClassLike(declaration)) continue;
        for (const clause of declaration.heritageClauses ?? []) {
            if (clause.token !== ts.SyntaxKind.ImplementsKeyword) continue;
            for (const implemented of clause.types) result.push(checker.getTypeAtLocation(implemented));
        }
    }
    return result;
}

/** A `this` parameter only declares a type; no call passes an argument for it. */
export function isThisParameter(parameter: ts.ParameterDeclaration): boolean {
    return ts.isIdentifier(parameter.name) && parameter.name.text === "this";
}

/** The parameters in the order of a call's arguments. */
export function parametersWithArguments(func: ts.SignatureDeclaration): ts.ParameterDeclaration[] {
    return func.parameters.filter((parameter) => !isThisParameter(parameter));
}

const runtimeFunctionKinds = new Set([
    ts.SyntaxKind.FunctionDeclaration,
    ts.SyntaxKind.FunctionExpression,
    ts.SyntaxKind.ArrowFunction,
    ts.SyntaxKind.MethodDeclaration,
    ts.SyntaxKind.Constructor,
    ts.SyntaxKind.GetAccessor,
    ts.SyntaxKind.SetAccessor,
    ts.SyntaxKind.ClassStaticBlockDeclaration,
]);

export function isRuntimeFunction(node: ts.Node): boolean {
    return runtimeFunctionKinds.has(node.kind);
}

/** Functions that bind their own `arguments`, `super`, and `new.target`; arrow functions don't. */
export function bindsOwnArgumentsAndSuper(node: ts.Node): boolean {
    return isRuntimeFunction(node) && node.kind !== ts.SyntaxKind.ArrowFunction;
}

/** Class members other than methods run with their own `this` (field initializers). */
export function isClassFieldInitializerBoundary(node: ts.Node): boolean {
    return ts.isPropertyDeclaration(node) && ts.isClassLike(node.parent);
}

export function enclosingRuntimeFunction(node: ts.Node): ts.Node | undefined {
    for (let current = node.parent; current; current = current.parent) {
        if (isRuntimeFunction(current)) return current;
    }
    return undefined;
}

/** True for the `arguments` object of a function, not a declaration with that name. */
export function isImplicitArguments(checker: ts.TypeChecker, identifier: ts.Identifier): boolean {
    if (identifier.text !== "arguments") return false;
    const symbol = checker.getSymbolAtLocation(identifier);
    return !symbol?.declarations || symbol.declarations.length === 0;
}

/**
 * Outside strict mode, `arguments` aliases the parameters. Whether code runs in strict mode depends on how it is
 * compiled and loaded, so this doesn't try to tell.
 * Finds a use of `arguments` through which a parameter's value could change: any other than reading one member.
 */
export function findArgumentsThatCanChange(checker: ts.TypeChecker, parameter: ts.Symbol): ts.Node | undefined {
    return findArgumentsOfItsFunction(checker, parameter, (use) => !isReadOfOneMember(use));
}

/** Finds a use of `arguments` that could see a change of a parameter's value: any other than reading the length. */
export function findArgumentsThatCanSee(checker: ts.TypeChecker, parameter: ts.Symbol): ts.Node | undefined {
    const isReadOfLength = (use: ts.Identifier) =>
        isReadOfOneMember(use) && ts.isPropertyAccessExpression(use.parent) && use.parent.name.text === "length";
    return findArgumentsOfItsFunction(checker, parameter, (use) => !isReadOfLength(use));
}

function findArgumentsOfItsFunction(
    checker: ts.TypeChecker,
    symbol: ts.Symbol,
    matches: (use: ts.Identifier) => boolean,
): ts.Node | undefined {
    for (const declaration of symbol.declarations ?? []) {
        const parameter = ts.findAncestor(declaration, ts.isParameter);
        if (!parameter) continue;
        const itsFunction = parameter.parent;
        let found: ts.Node | undefined;
        forEachDescendant(itsFunction, (node) => {
            if (found || !ts.isIdentifier(node) || !isImplicitArguments(checker, node)) return;
            if (functionOfArguments(node) === itsFunction && matches(node)) found = node;
        });
        if (found) return found;
    }
    return undefined;
}

/** The function whose `arguments` the identifier names. A member's name and decorators use the ones around the member. */
function functionOfArguments(identifier: ts.Identifier): ts.Node | undefined {
    let isInParameterDecorator = false;
    for (let child: ts.Node = identifier; child.parent; child = child.parent) {
        const parent = child.parent;
        if (ts.isDecorator(child) && ts.isParameter(parent)) isInParameterDecorator = true;
        if (!bindsOwnArgumentsAndSuper(parent)) continue;
        const isOutside = isInParameterDecorator || ts.isDecorator(child) || ts.isComputedPropertyName(child);
        if (!isOutside) return parent;
        isInParameterDecorator = false;
    }
    return undefined;
}

/** `object.member` or `object[index]` that is only read, so nothing gets hold of the object itself. */
function isReadOfOneMember(object: ts.Identifier): boolean {
    const access = object.parent;
    if (!ts.isPropertyAccessExpression(access) && !ts.isElementAccessExpression(access)) return false;
    if (access.expression !== object) return false;
    const outer = skipParenthesesUpward(access);
    const isCalled =
        (ts.isCallExpression(outer.parent) && outer.parent.expression === outer) ||
        (ts.isTaggedTemplateExpression(outer.parent) && outer.parent.tag === outer);
    return !isCalled && !isAssignmentTarget(access) && !ts.isDeleteExpression(outer.parent);
}

/** True when the expression is a target that gets assigned, not a value that is read. */
export function isAssignmentTarget(node: ts.Node): boolean {
    const outer = skipParenthesesUpward(node);
    const parent = outer.parent;
    if (ts.isBinaryExpression(parent) && parent.left === outer && isAssignmentOperator(parent.operatorToken.kind))
        return true;
    if (
        (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) &&
        isIncrementOrDecrement(parent.operator)
    ) {
        return true;
    }
    if ((ts.isForInStatement(parent) || ts.isForOfStatement(parent)) && parent.initializer === outer) return true;
    if (ts.isShorthandPropertyAssignment(parent) || ts.isSpreadAssignment(parent) || ts.isSpreadElement(parent)) {
        return isDestructuringTarget(parent.parent);
    }
    if (ts.isPropertyAssignment(parent) && parent.initializer === outer) return isDestructuringTarget(parent.parent);
    if (ts.isArrayLiteralExpression(parent)) return isDestructuringTarget(parent);
    return false;
}

export function isDestructuringTarget(literal: ts.Node): boolean {
    if (!ts.isObjectLiteralExpression(literal) && !ts.isArrayLiteralExpression(literal)) return false;
    return isAssignmentTarget(literal);
}

export function isAssignmentOperator(kind: ts.SyntaxKind): boolean {
    return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
}

export function isIncrementOrDecrement(operator: ts.SyntaxKind): boolean {
    return operator === ts.SyntaxKind.PlusPlusToken || operator === ts.SyntaxKind.MinusMinusToken;
}

/** A call of `eval` by that name is a direct eval; parentheses and type assertions around the name leave it one. */
export function isDirectEvalCall(node: ts.Node): boolean {
    if (!ts.isCallExpression(node)) return false;
    let callee: ts.Expression = node.expression;
    while (isParenthesesOrTypeAssertion(callee)) callee = callee.expression;
    return ts.isIdentifier(callee) && callee.text === "eval";
}

export function findDirectEval(program: ts.Program, workspace: Workspace, fileNames: ReadonlySet<string>) {
    for (const fileName of fileNames) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile || !workspace.files.has(fileName)) continue;
        let found: ReturnType<typeof siteOf> | undefined;
        forEachDescendant(sourceFile, (node) => {
            if (!found && isDirectEvalCall(node)) found = siteOf(sourceFile, node);
        });
        if (found) return found;
    }
    return undefined;
}

/**
 * Property names reach the runtime as text in `in`, bracket access, string literal types, and computed keys.
 * A string the rename doesn't change there could stop matching the renamed member.
 */
export function findStringsNamingMember(
    program: ts.Program,
    workspace: Workspace,
    checker: ts.TypeChecker,
    name: string,
    renamedSpans: ReadonlySet<string> = new Set(),
    isTheMember: (declaration: ts.Declaration) => boolean = () => false,
) {
    const sites: ReturnType<typeof siteOf>[] = [];
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        forEachDescendant(sourceFile, (node) => {
            if (ts.isComputedPropertyName(node)) {
                const keyType = checker.getTypeAtLocation(node.expression);
                const keyTypes = keyType.isUnion() ? keyType.types : [keyType];
                if (keyTypes.some((type) => type.isStringLiteral() && type.value === name))
                    sites.push(siteOf(sourceFile, node));
                return;
            }
            if (ts.isElementAccessExpression(node) && !ts.isStringLiteralLike(node.argumentExpression)) {
                if (isIndexedByConstantKey(node)) sites.push(siteOf(sourceFile, node.argumentExpression));
                return;
            }
            if (!ts.isStringLiteralLike(node) || node.text !== name) return;
            if (renamedSpans.has(`${fileName}#${node.getStart(sourceFile) + 1}`)) return;
            const parent = node.parent;
            const isInOperand =
                ts.isBinaryExpression(parent) &&
                parent.operatorToken.kind === ts.SyntaxKind.InKeyword &&
                parent.left === node;
            const isBracketKey = ts.isElementAccessExpression(parent) && parent.argumentExpression === node;
            const isLiteralType = ts.isLiteralTypeNode(parent);
            if (isInOperand || isBracketKey || isLiteralType || isPassedWithTheMember(node, parent))
                sites.push(siteOf(sourceFile, node));
        });
    }
    return sites;

    /** `bag[key]`, where the key is known and an index signature lets the read compile without the member. */
    function isIndexedByConstantKey({ expression, argumentExpression }: ts.ElementAccessExpression): boolean {
        const key = checker.getTypeAtLocation(argumentExpression);
        const keys = key.isUnion() ? key.types : [key];
        if (!keys.some((part) => part.isStringLiteral() && part.value === name)) return false;
        const object = checker.getApparentType(checker.getTypeAtLocation(expression));
        return object.getStringIndexType() !== undefined && object.getProperty(name) !== undefined;
    }

    /** `Object.defineProperty(order, "total", …)` and `Object.hasOwn(order, "total")`: the function can look up the member by name. */
    function isPassedWithTheMember(name: ts.StringLiteralLike, call: ts.Node): boolean {
        if (!ts.isCallExpression(call) || !call.arguments.includes(name)) return false;
        const others = call.arguments.filter((argument) => argument !== name);
        if (ts.isPropertyAccessExpression(call.expression)) others.push(call.expression.expression);
        const looksUpByName = isReflectiveCall(call);
        return others.some((other) => {
            const type = checker.getTypeAtLocation(other);
            if (looksUpByName && type.flags & (ts.TypeFlags.NonPrimitive | ts.TypeFlags.Any | ts.TypeFlags.Unknown))
                return true;
            const parts = type.isUnion() ? type.types : [type];
            return parts.some((part) => part.getProperty(name.text)?.declarations?.some(isTheMember));
        });
    }
}

/** A call of a function of the language that takes an object and the name of a member. */
export function isReflectiveCall({ expression }: ts.CallExpression): boolean {
    if (!ts.isPropertyAccessExpression(expression)) return false;
    const { name } = expression;
    if (ts.isIdentifier(expression.expression) && expression.expression.text === "Reflect") return true;
    return ["hasOwn", "hasOwnProperty", "defineProperty", "getOwnPropertyDescriptor"].includes(name.text);
}
