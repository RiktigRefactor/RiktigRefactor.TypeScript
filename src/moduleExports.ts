import ts from "typescript";
import type { TextEdit } from "./edits.js";
import { type ExportedNames, exportedNamesOf, withoutAliases } from "./exportedNames.js";
import { type Analysis, Refusal } from "./methodSupport.js";
import {
    findDynamicMemberAccesses,
    isAssignmentTarget,
    isParenthesesOrTypeAssertion,
    isUntypedObject,
    skipParenthesesUpward,
} from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/** True when other files can import the declaration from its module, under any name. */
export function isExportedFromItsModule({ checker }: Analysis, declaration: ts.NamedDeclaration): boolean {
    const module = checker.getSymbolAtLocation(declaration.getSourceFile());
    const symbol = declaration.name && checker.getSymbolAtLocation(declaration.name);
    if (!module || !symbol) return false;
    const exportSymbol = checker.getExportSymbolOfSymbol(symbol);
    return checker
        .getExportsOfModule(module)
        .some((exported) => withoutAliases(checker, exported) === withoutAliases(checker, exportSymbol));
}

/**
 * Refuses when an export of the module could be reached other than by a name that the tool finds: through the module's
 * namespace as a value, as after `import * as` or `import()`, or through a value of type `any`.
 */
export function checkExportIsOnlyUsedByName(
    analysis: Analysis,
    workspace: Workspace,
    declaration: ts.NamedDeclaration,
) {
    const { program, checker } = analysis;
    const exported = exportedNamesOf(program, workspace, declaration);
    checkModuleIsNotUsedAsValue(analysis, workspace, exported);
    const [access] = findDynamicMemberAccesses(program, workspace, checker, exported.names);
    if (access) {
        throw new Refusal(
            "dynamic-access-possible",
            `\`${access.name}\` is accessed on a value of type \`any\` or \`unknown\`, which may be this module.`,
        );
    }
    const computed = findComputedNameOnUntypedObject(analysis, workspace, exported.names);
    if (computed) {
        throw new Refusal(
            "dynamic-access-possible",
            "A value of type `any` or `unknown`, which may be this module, is accessed with a computed name, and a string has the name of the export.",
            computed,
        );
    }
    const given = findNameGivenWithUntypedObject(analysis, workspace, exported.names);
    if (given) {
        throw new Refusal(
            "dynamic-access-possible",
            "The name of the export is given together with a value of type `any` or `unknown`, which may be this module.",
            given,
        );
    }
}

/**
 * Refuses when code could give the module another value for the export, as a test does that replaces a function.
 * CommonJS lets it when the module declares the function, but not when it passes on what it imports.
 */
export function checkExportIsNotAssigned(
    analysis: Analysis,
    workspace: Workspace,
    declaration: ts.NamedDeclaration,
    references: readonly ts.Node[],
) {
    if (isEsModuleOfNode(workspace, declaration.getSourceFile())) return;
    const { program, checker } = analysis;
    const exported = exportedNamesOf(program, workspace, declaration);
    checkModuleIsNotUsedAsValue(analysis, workspace, exported, isListed);
    const checkIsNotAssigned = (name: ts.Node | undefined) => {
        if (!name) return;
        throw new Refusal(
            "method-used-as-value",
            "This may replace the function in the module that exports it, which is not possible for one that the module imports.",
            name,
        );
    };
    checkIsNotAssigned(references.find(isAssignedMember));
    checkIsNotAssigned(
        findDynamicMemberAccesses(program, workspace, checker, exported.names, isAssignedMember)[0]?.nameNode,
    );
    checkIsNotAssigned(findNameGivenWithUntypedObject(analysis, workspace, exported.names));
}

/** Finds `module[name]` on a value of type `any`, when a string of the workspace has one of the names. */
function findComputedNameOnUntypedObject(
    { program, checker }: Analysis,
    workspace: Workspace,
    names: readonly string[],
): ts.Node | undefined {
    let access: ts.Node | undefined;
    let hasString = false;
    for (const fileName of workspace.files.keys()) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (ts.isStringLiteralLike(node) && names.includes(node.text)) hasString = true;
            if (access || !ts.isElementAccessExpression(node) || ts.isLiteralExpression(node.argumentExpression))
                return;
            const key = checker.getTypeAtLocation(node.argumentExpression);
            const isName = !(key.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.ESSymbolLike));
            if (isName && isUntypedObject(checker.getTypeAtLocation(node.expression))) access = node;
        });
    }
    return hasString ? access : undefined;
}

/** Finds the name in `stub(module, "total")`, `Object.defineProperty(module, "total", …)` and the like. */
function findNameGivenWithUntypedObject(
    { program, checker }: Analysis,
    workspace: Workspace,
    names: readonly string[],
): ts.Node | undefined {
    let found: ts.Node | undefined;
    for (const fileName of workspace.files.keys()) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (found || !ts.isCallExpression(node)) return;
            const isName = (argument: ts.Node) => ts.isStringLiteralLike(argument) && names.includes(argument.text);
            const name = node.arguments.slice(1).find(isName);
            if (name && isUntypedObject(checker.getTypeAtLocation(node.arguments[0]))) found = name;
        });
    }
    return found;
}

/** True when Node.js runs the file as an ES module, whose exports only the module itself can change. */
function isEsModuleOfNode({ compilerOptions }: Workspace, sourceFile: ts.SourceFile): boolean {
    const module = compilerOptions.module ?? ts.ModuleKind.None;
    const isForNode = module >= ts.ModuleKind.Node16 && module <= ts.ModuleKind.NodeNext;
    return isForNode && sourceFile.impliedNodeFormat === ts.ModuleKind.ESNext;
}

function isAssignedMember(name: ts.Node): boolean {
    const { parent } = name;
    const isMember =
        (ts.isPropertyAccessExpression(parent) && parent.name === name) ||
        (ts.isElementAccessExpression(parent) && parent.argumentExpression === name);
    if (!isMember) return false;
    return isAssignmentTarget(parent) || ts.isDeleteExpression(skipParenthesesUpward(parent).parent);
}

/** `Object.keys(module)` and similar calls, which only read the exports. */
function isListed({ parent }: ts.Node): boolean {
    return (
        ts.isCallExpression(parent) &&
        ts.isPropertyAccessExpression(parent.expression) &&
        parent.expression.expression.getText() === "Object" &&
        ["keys", "values", "entries"].includes(parent.expression.name.text)
    );
}

/**
 * Finds where a module that has the export is given to something that does not keep the names of its exports, such as a
 * `Record<string, …>` or a parameter of type `any`, which could read the export by its name.
 */
export function findModuleWithoutNames(
    { program, checker }: Analysis,
    workspace: Workspace,
    declaration: ts.NamedDeclaration,
): ts.Node | undefined {
    const { names, symbol } = exportedNamesOf(program, workspace, declaration);
    let found: ts.Node | undefined;
    for (const fileName of names.length > 0 ? workspace.files.keys() : []) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (found || !ts.isExpression(node) || ts.isLiteralExpression(node) || isListed(node)) return;
            const type = checker.getTypeAtLocation(node);
            const property = names.map((name) => type.getProperty(name)).find((member) => member !== undefined);
            if (!property || withoutAliases(checker, property) !== symbol) return;
            const { parent } = node;
            const isAsserted = ts.isAsExpression(parent) || ts.isTypeAssertionExpression(parent);
            const target = isAsserted ? checker.getTypeAtLocation(parent) : checker.getContextualType(node);
            if (target && (isUntypedObject(target) || target.getStringIndexType())) found = node;
        });
    }
    return found;
}

/** Refuses when a module that has the export is used other than to take exports from it by name. */
function checkModuleIsNotUsedAsValue(
    { program, checker }: Analysis,
    workspace: Workspace,
    { names, files, symbol }: ExportedNames,
    isAlsoAllowed: (use: ts.Expression) => boolean = () => false,
) {
    const refusal = (node: ts.Node) =>
        new Refusal(
            "method-used-as-value",
            `The module that exports \`${names.join("`, `")}\` is used here as a whole value, or loaded in a way the tool can't follow, so the function could be reached without its name.`,
            node,
        );
    const isExposing = (specifier: ts.Node | undefined) =>
        specifier !== undefined &&
        ts.isStringLiteralLike(specifier) &&
        files.has(workspace.resolveModule(specifier)?.resolvedFileName ?? "");
    /** Whatever the value came from, such as `import * as`, `await import()`, and `as typeof import("…")`. */
    const isModule = (node: ts.Node) => hasExport(checker.getTypeAtLocation(node));
    const hasExport = (type: ts.Type): boolean => {
        if (type.isUnionOrIntersection()) return type.types.some(hasExport);
        return names.some((name) => {
            const property = type.getProperty(name);
            return property !== undefined && withoutAliases(checker, property) === symbol;
        });
    };
    for (const fileName of workspace.files.keys()) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (ts.isNamespaceExport(node) && isExposing(node.parent.moduleSpecifier)) throw refusal(node);
            if (ts.isCallExpression(node) && loadsAtRunTime(node) && isExposing(node.arguments[0])) {
                const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
                const isFollowed = isImport ? isAwaited(node) : isModule(node) || takesMembersByName(node);
                if (!isFollowed) throw refusal(node);
            }
            if (!ts.isExpression(node) || ts.isLiteralExpression(node) || !isModule(node)) return;
            if (!isFollowedModule(node, isModule) && !isAlsoAllowed(node)) throw refusal(node);
        });
    }
}

/**
 * True where the module only gives exports by name, or goes to something whose uses are checked as well, because its
 * type tells that it holds the module.
 */
function isFollowedModule(node: ts.Expression, isModule: (node: ts.Node) => boolean): boolean {
    const { parent } = node;
    if (ts.isPropertyAccessExpression(parent)) return true;
    if (ts.isQualifiedName(parent) || ts.isTypeQueryNode(parent) || ts.isExpressionStatement(parent)) return true;
    if (ts.isElementAccessExpression(parent))
        return parent.expression === node && ts.isStringLiteralLike(parent.argumentExpression);
    if (ts.isAwaitExpression(parent) || isParenthesesOrTypeAssertion(parent)) return isModule(parent);
    if (ts.isBinaryExpression(parent)) {
        const isAssignment = parent.operatorToken.kind === ts.SyntaxKind.EqualsToken;
        return isAssignment && ts.isIdentifier(parent.left) && isModule(parent.left);
    }
    if (ts.isImportEqualsDeclaration(parent))
        return !parent.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isVariableDeclaration(parent) && parent.initializer === node)
        return takesFromPattern(parent.name) || (ts.isIdentifier(parent.name) && isModule(parent.name));
    if (ts.isShorthandPropertyAssignment(parent) || ts.isExportSpecifier(parent)) return false;
    return (parent as ts.NamedDeclaration).name === node || (parent as ts.BindingElement).propertyName === node;
}

function takesFromPattern(name: ts.BindingName): boolean {
    return ts.isObjectBindingPattern(name) && name.elements.every((element) => !element.dotDotDotToken);
}

function loadsAtRunTime({ expression }: ts.CallExpression): boolean {
    return (
        expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(expression) && expression.text === "require")
    );
}

/** `await import(…)`, `import(…).then((module) => …)`, and a load whose result is not used. */
function isAwaited(load: ts.CallExpression): boolean {
    let value: ts.Node = load;
    while (ts.isParenthesizedExpression(value.parent)) value = value.parent;
    const { parent } = value;
    if (ts.isAwaitExpression(parent) || ts.isExpressionStatement(parent)) return true;
    if (!ts.isPropertyAccessExpression(parent) || parent.name.text !== "then") return false;
    const call = parent.parent;
    if (!ts.isCallExpression(call) || call.expression !== parent) return false;
    const [callback] = call.arguments;
    if (!callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) return false;
    const usesArguments = ts.isFunctionExpression(callback);
    const [module] = callback.parameters;
    if (!module) return !usesArguments;
    const isFollowed = ts.isIdentifier(module.name) || takesFromPattern(module.name);
    return !usesArguments && !module.dotDotDotToken && !module.type && isFollowed;
}

/** `require(…).name` and `const { name } = require(…)`, without a rest element. */
function takesMembersByName(load: ts.CallExpression): boolean {
    let value: ts.Node = load;
    while (ts.isParenthesizedExpression(value.parent)) value = value.parent;
    const { parent } = value;
    if (ts.isPropertyAccessExpression(parent)) return parent.expression === value;
    return ts.isVariableDeclaration(parent) && takesFromPattern(parent.name);
}

/** The `export { … }` specifiers of the declaration's own file that export it, without `from`. */
export function localExportSpecifiers({ checker }: Analysis, declaration: ts.NamedDeclaration): ts.ExportSpecifier[] {
    const symbol = checker.getSymbolAtLocation(declaration.name!);
    const result: ts.ExportSpecifier[] = [];
    forEachDescendant(declaration.getSourceFile(), (node) => {
        if (!ts.isExportSpecifier(node) || node.parent.parent.moduleSpecifier) return;
        const target = checker.getExportSpecifierLocalTargetSymbol(node);
        if (target && checker.getExportSymbolOfSymbol(target) === symbol) result.push(node);
        else if (target && target === symbol) result.push(node);
    });
    return result;
}

/** Removes the items from their comma-separated list, leaving the braces. */
export function removeListItems(
    sourceFile: ts.SourceFile,
    items: ts.NodeArray<ts.Node>,
    removed: ReadonlySet<ts.Node>,
): TextEdit[] {
    const { fileName } = sourceFile;
    const edits: TextEdit[] = [];
    for (let index = 0; index < items.length; index++) {
        if (!removed.has(items[index])) continue;
        let last = index;
        while (last + 1 < items.length && removed.has(items[last + 1])) last++;
        let start = items[index].getStart(sourceFile);
        let end = items[last].end;
        if (last + 1 < items.length) end = items[last + 1].getStart(sourceFile);
        else if (index > 0) start = items[index - 1].end;
        else if (items.hasTrailingComma) end = sourceFile.text.indexOf(",", end) + 1;
        edits.push({ fileName, start, end, newText: "" });
        index = last;
    }
    return edits;
}
