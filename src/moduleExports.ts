import ts from "typescript";
import type { TextEdit } from "./edits.js";
import { type ExportedNames, exportedNamesOf, withoutAliases } from "./exportedNames.js";
import { findModuleObjectUsedAsWhole, isEsModuleOfNode, type ModuleObjects } from "./loadedModules.js";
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
    const givesExport = exportTaker(analysis, exported);
    checkModuleIsNotUsedAsValue(analysis, workspace, exported.files, givesExport);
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
    checkNoModuleObjectIsUsedAsWhole(analysis, workspace, exported.files, givesExport, (name) =>
        exported.names.includes(name),
    );
}

/**
 * Refuses when code could see that the target of a move has one more export, or that the module that the function
 * leaves passes it on instead of declaring it. In CommonJS output that puts the export in another place among the
 * others, and makes it a getter without a setter, which a test can no longer replace.
 */
export function checkMovedExportIsNotObserved(
    analysis: Analysis,
    workspace: Workspace,
    func: ts.FunctionDeclaration,
    targetFile: ts.SourceFile,
    references: readonly ts.Node[],
) {
    const { program, checker } = analysis;
    const targetFiles = filesPassingOn(analysis, workspace, targetFile.fileName);
    const isTarget = typeOfModuleIn(analysis, targetFiles);
    checkModuleIsNotUsedAsValue(analysis, workspace, targetFiles, isTarget);
    const exported = exportedNamesOf(program, workspace, func);
    const isReplaceable = exported.names.length > 0 && !isEsModuleOfNode(workspace, func.getSourceFile());
    const isAddedName = (name: string, onlyFrom: readonly string[] | undefined) =>
        name === func.name!.text &&
        onlyFrom !== undefined &&
        onlyFrom.every((fileName) => targetFiles.has(fileName) && !exported.files.has(fileName));
    if (!isReplaceable) {
        checkNoModuleObjectIsUsedAsWhole(analysis, workspace, targetFiles, isTarget, (name, _, onlyFrom) =>
            isAddedName(name, onlyFrom),
        );
        return;
    }
    const givesExport = exportTaker(analysis, exported);
    checkModuleIsNotUsedAsValue(analysis, workspace, exported.files, givesExport);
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
    checkNoModuleObjectIsUsedAsWhole(
        analysis,
        workspace,
        new Set([...targetFiles, ...exported.files]),
        (type) => isTarget(type) || givesExport(type),
        (name, nameNode, onlyFrom) =>
            isAddedName(name, onlyFrom) || (exported.names.includes(name) && isAssignedMember(nameNode)),
    );
}

/** The file, and those that pass on whatever it exports by `export * from`, also through others. */
function filesPassingOn({ program }: Analysis, workspace: Workspace, fileName: string): Set<string> {
    const files = new Set([fileName]);
    for (const passedOn of files) {
        for (const other of workspace.files.keys()) {
            const passesOn = program
                .getSourceFile(other)
                ?.statements.some(
                    (statement) =>
                        ts.isExportDeclaration(statement) &&
                        !statement.exportClause &&
                        statement.moduleSpecifier !== undefined &&
                        ts.isStringLiteral(statement.moduleSpecifier) &&
                        workspace.resolveModule(statement.moduleSpecifier)?.resolvedFileName === passedOn,
                );
            if (passesOn) files.add(other);
        }
    }
    return files;
}

type TypeTest = (type: ts.Type) => boolean;

/** Tells whether a value of the type has the export as a member. */
function exportTaker({ checker }: Analysis, { names, symbol }: ExportedNames): TypeTest {
    const givesExport = (type: ts.Type): boolean => {
        if (type.isUnionOrIntersection()) return type.types.some(givesExport);
        return names.some((name) => {
            const property = type.getProperty(name);
            return property !== undefined && withoutAliases(checker, property) === symbol;
        });
    };
    return givesExport;
}

/** Tells whether a type is that of the module of one of the files, also in the form that `import()` gives it. */
function typeOfModuleIn({ program, checker }: Analysis, files: ReadonlySet<string>): TypeTest {
    const modules = [...files]
        .map((fileName) => checker.getSymbolAtLocation(program.getSourceFile(fileName)!))
        .filter((module) => module !== undefined)
        .map((module) =>
            checker
                .getExportsOfModule(module)
                .filter((exported) => withoutAliases(checker, exported).flags & ts.SymbolFlags.Value),
        );
    const isModule = (type: ts.Type): boolean => {
        if (type.isUnionOrIntersection()) return type.types.some(isModule);
        const declaration = (type.getSymbol() as ts.Symbol | undefined)?.valueDeclaration;
        if (declaration && ts.isSourceFile(declaration)) return files.has(declaration.fileName);
        return modules.some(
            (exports) =>
                exports.length > 0 &&
                exports.every((exported) => {
                    const property = type.getProperty(exported.name);
                    return property && withoutAliases(checker, property) === withoutAliases(checker, exported);
                }),
        );
    };
    return isModule;
}

function checkNoModuleObjectIsUsedAsWhole(
    analysis: Analysis,
    workspace: Workspace,
    files: ReadonlySet<string>,
    isModule: TypeTest,
    isNameChanged: ModuleObjects["isNameChanged"],
) {
    const isKnownModule = (node: ts.Node) => isModule(analysis.checker.getTypeAtLocation(node));
    const use = findModuleObjectUsedAsWhole(analysis, workspace, { files, isKnownModule, isNameChanged });
    if (!use) return;
    throw new Refusal(
        "dynamic-access-possible",
        "This may be an object with the exports of a module that the refactoring changes, used other than to take exports from it by fixed names, so the change could be seen.",
        use,
    );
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

/** Refuses when one of the modules is used other than to take exports from it by name. */
function checkModuleIsNotUsedAsValue(
    { program, checker }: Analysis,
    workspace: Workspace,
    files: ReadonlySet<string>,
    isModuleType: TypeTest,
) {
    const refusal = (node: ts.Node) =>
        new Refusal(
            "method-used-as-value",
            "A module whose exports the refactoring changes is used here as a whole value, or loaded in a way the tool can't follow, so the change could be seen.",
            node,
        );
    const isExposing = (specifier: ts.Node | undefined) =>
        specifier !== undefined &&
        ts.isStringLiteralLike(specifier) &&
        files.has(workspace.resolveModule(specifier)?.resolvedFileName ?? "");
    /** Whatever the value came from, such as `import * as`, `await import()`, and `as typeof import("…")`. */
    const isModule = (node: ts.Node) => isModuleType(checker.getTypeAtLocation(node));
    for (const fileName of workspace.files.keys()) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (ts.isNamespaceExport(node) && isExposing(node.parent.moduleSpecifier)) throw refusal(node);
            if (!ts.isExpression(node) || ts.isLiteralExpression(node) || !isModule(node)) return;
            if (!isFollowedModule(node, isModule)) throw refusal(node);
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
