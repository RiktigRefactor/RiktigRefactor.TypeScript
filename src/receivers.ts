import ts from "typescript";
import { type Analysis, memberNameText, Refusal } from "./methodSupport.js";
import {
    bindsOwnArgumentsAndSuper,
    isAssignmentOperator,
    isClassFieldInitializerBoundary,
    isDestructuringTarget,
    isSubtypeByHeritage,
    isUntypedObject,
} from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * Refuses unless the expression surely gives an instance of the class or of a subclass: an object creation, `this`,
 * or a `const` that holds one of those. Its type is not proof: another class can have the same shape,
 * and annotations are not enforced at run time.
 */
export function checkIsInstanceOf(
    analysis: Analysis,
    workspace: Workspace,
    receiver: ts.Expression,
    expected: ts.ClassDeclaration,
) {
    const created = createdClass(analysis, workspace, receiver, 0);
    if (created && classAndBases(analysis, created)?.includes(expected)) return;
    throw new Refusal(
        "receiver-may-be-null",
        `This call's receiver can't be proved to be an instance of \`${expected.name!.text}\`: it could be null, or another object of the same shape.`,
        receiver,
    );
}

/**
 * Refuses when an instance of the class could get a property of its own with the name of the new method, or lose the
 * class's methods, or when code asks whether an object has a member of that name.
 */
export function checkInstancesHaveTheMethod(
    { program, checker }: Analysis,
    workspace: Workspace,
    classDeclaration: ts.ClassDeclaration,
    methodName: string,
) {
    const classType = checker.getTypeAtLocation(classDeclaration);
    const mayBeInstance = (node: ts.Node) => {
        const type = checker.getTypeAtLocation(node);
        const known = checker.getBaseConstraintOfType(type) ?? type;
        return isSubtypeByHeritage(checker, known, classType) || isSubtypeByHeritage(checker, classType, known);
    };
    const mayHaveTheName = (source: ts.Node) => {
        const type = checker.getTypeAtLocation(source);
        const known = checker.getBaseConstraintOfType(type) ?? type;
        const saysWhatItHas = !isUntypedObject(known) && known.getProperties().length > 0;
        return !saysWhatItHas || known.getProperty(methodName) !== undefined || known.getStringIndexType();
    };
    for (const fileName of workspace.files.keys()) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (ts.isBinaryExpression(node)) {
                const { left, operatorToken } = node;
                const asksForTheName = ts.isStringLiteralLike(left) && left.text === methodName;
                if (operatorToken.kind === ts.SyntaxKind.InKeyword && asksForTheName) {
                    throw new Refusal(
                        "string-names-symbol",
                        `This looks for a member named \`${methodName}\`, which instances would start to have.`,
                        left,
                    );
                }
                if (!isAssignmentOperator(operatorToken.kind) || !ts.isElementAccessExpression(left)) return;
                const key = checker.getTypeAtLocation(left.argumentExpression);
                if (key.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.Any) && !key.isStringLiteral())
                    checkIsNotInstance(left.expression);
            }
            if (!ts.isCallExpression(node)) return;
            const [target, ...sources] = node.arguments;
            const changes = /^(Object|Reflect)\.(assign|definePropert(y|ies)|setPrototypeOf|set)$/;
            const [, , change] = changes.exec(node.expression.getText()) ?? [];
            if (!change || !target) return;
            if (change !== "assign" || sources.some((source) => ts.isSpreadElement(source) || mayHaveTheName(source)))
                checkIsNotInstance(target);
        });
    }

    function checkIsNotInstance(object: ts.Expression) {
        if (!mayBeInstance(object)) return;
        throw new Refusal(
            "structurally-related-type",
            `This could give an instance of \`${classDeclaration.name!.text}\` its own member named \`${methodName}\`, or take the class's methods from it, so a call would not reach the new method.`,
            object,
        );
    }
}

function createdClass(
    analysis: Analysis,
    workspace: Workspace,
    expression: ts.Expression,
    depth: number,
): ts.ClassDeclaration | undefined {
    while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
    if (depth > 5) return undefined;
    if (expression.kind === ts.SyntaxKind.ThisKeyword) return classOfThis(analysis, workspace, expression);
    if (ts.isNewExpression(expression)) {
        const created = classNamedBy(analysis.checker, expression.expression);
        const constructed = created && classAndBases(analysis, created);
        return constructed?.every(givesItsOwnInstance) ? created : undefined;
    }
    if (!ts.isIdentifier(expression)) return undefined;
    const declaration = analysis.checker.getSymbolAtLocation(expression)?.valueDeclaration;
    const isConstWithValue =
        declaration &&
        ts.isVariableDeclaration(declaration) &&
        ts.isIdentifier(declaration.name) &&
        declaration.initializer &&
        ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const;
    return isConstWithValue ? createdClass(analysis, workspace, declaration.initializer, depth + 1) : undefined;
}

/** A constructor can return another object than the one it was called for. A decorator can replace the class. */
function givesItsOwnInstance(classDeclaration: ts.ClassDeclaration): boolean {
    if (ts.getDecorators(classDeclaration)?.length) return false;
    return !classDeclaration.members.some((member) => ts.isConstructorDeclaration(member) && returnsAValue(member));
}

function returnsAValue(constructor: ts.ConstructorDeclaration): boolean {
    let found = false;
    const visit = (node: ts.Node) => {
        if (ts.isFunctionLike(node)) return;
        if (ts.isReturnStatement(node) && node.expression) found = true;
        ts.forEachChild(node, visit);
    };
    if (constructor.body) ts.forEachChild(constructor.body, visit);
    return found;
}

/** The class and the classes it extends, or undefined when one of them is not known. */
function classAndBases(analysis: Analysis, classDeclaration: ts.ClassDeclaration) {
    const result: ts.ClassDeclaration[] = [];
    for (let current: ts.ClassDeclaration | undefined = classDeclaration; current;) {
        if (result.includes(current)) return undefined;
        result.push(current);
        const base: ts.Expression | undefined = baseExpression(current);
        if (!base || isFromStandardLibrary(analysis, base)) return result;
        current = classNamedBy(analysis.checker, base);
        if (!current) return undefined;
    }
    return undefined;
}

function baseExpression(classLike: ts.ClassLikeDeclaration): ts.Expression | undefined {
    const clause = classLike.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword);
    return clause?.types[0]?.expression;
}

function classNamedBy(checker: ts.TypeChecker, name: ts.Expression): ts.ClassDeclaration | undefined {
    if (!ts.isIdentifier(name)) return undefined;
    let symbol = checker.getSymbolAtLocation(name);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.valueDeclaration;
    return declaration && ts.isClassDeclaration(declaration) ? declaration : undefined;
}

function isFromStandardLibrary({ program, checker }: Analysis, name: ts.Expression): boolean {
    const declarations = checker.getSymbolAtLocation(name)?.declarations ?? [];
    return (
        declarations.length > 0 &&
        declarations.every((declaration) => program.isSourceFileDefaultLibrary(declaration.getSourceFile()))
    );
}

/** The class whose instance `this` is, or undefined where `this` could be anything else. */
function classOfThis(analysis: Analysis, workspace: Workspace, use: ts.Node): ts.ClassDeclaration | undefined {
    for (let child = use; child.parent; child = child.parent) {
        const container = child.parent;
        const isMemberCode = bindsOwnArgumentsAndSuper(container) || isClassFieldInitializerBoundary(container);
        if (!isMemberCode) continue;
        if (ts.isDecorator(child) || ts.isComputedPropertyName(child)) return undefined;
        if (!ts.isClassElement(container) || !ts.isClassDeclaration(container.parent)) return undefined;
        if (ts.isClassStaticBlockDeclaration(container)) return undefined;
        if (ts.getCombinedModifierFlags(container) & ts.ModifierFlags.Static) return undefined;
        const isDetached = ts.isMethodDeclaration(container) && !isOnlyCalledOnObjects(analysis, workspace, container);
        return isDetached ? undefined : container.parent;
    }
    return undefined;
}

/**
 * True when every use of the method is a call `object.method()`, so its `this` is an object that has the method.
 * Looks at every member of that name, because the object can be used through an unrelated type that also has it.
 */
function isOnlyCalledOnObjects(analysis: Analysis, workspace: Workspace, method: ts.MethodDeclaration): boolean {
    const name = memberNameText(method.name);
    return name !== undefined && !isTakenByName(analysis, workspace, name) && !isTakenByKey(analysis, workspace, name);
}

function isTakenByName(analysis: Analysis, workspace: Workspace, name: string): boolean {
    for (const fileName of workspace.files.keys()) {
        const sourceFile = analysis.program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found = false;
        forEachDescendant(sourceFile, (node) => {
            if (ts.isPropertyAccessExpression(node) && node.name.text === name) {
                const isCalled = ts.isCallExpression(node.parent) && node.parent.expression === node;
                if (!isCalled) found = true;
            } else if (ts.isObjectBindingPattern(node) || ts.isObjectLiteralExpression(node)) {
                if (takesMember(node, name)) found = true;
            }
        });
        if (found) return true;
    }
    return false;
}

/** `{ name } = object`, as a declaration or an assignment. */
function takesMember(pattern: ts.ObjectBindingPattern | ts.ObjectLiteralExpression, name: string): boolean {
    if (ts.isObjectLiteralExpression(pattern)) {
        return (
            isDestructuringTarget(pattern) &&
            pattern.properties.some((property) => property.name && mayBeWrittenAs(property.name, name))
        );
    }
    return pattern.elements.some((element) => mayBeWrittenAs(element.propertyName ?? element.name, name));
}

function mayBeWrittenAs(name: ts.PropertyName | ts.BindingName, text: string): boolean {
    return ts.isComputedPropertyName(name) || memberNameText(name) === text;
}

/** True when a bracket access with a key that is not a number may take the member from an object that has it. */
function isTakenByKey(analysis: Analysis, workspace: Workspace, name: string): boolean {
    const { checker } = analysis;
    for (const fileName of workspace.files.keys()) {
        const sourceFile = analysis.program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found = false;
        forEachDescendant(sourceFile, (node) => {
            if (found || !ts.isElementAccessExpression(node)) return;
            const key = checker.getTypeAtLocation(node.argumentExpression);
            const keys = key.isUnion() ? key.types : [key];
            const mayBeName = keys.some(
                (part) => !(part.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.ESSymbolLike)) && !isOtherText(part),
            );
            if (mayBeName && checker.getTypeAtLocation(node.expression).getProperty(name)) found = true;
        });
        if (found) return true;
    }
    return false;

    function isOtherText(type: ts.Type): boolean {
        return type.isStringLiteral() && type.value !== name;
    }
}
