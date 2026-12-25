import ts from "typescript";
import type { TextEdit } from "./edits.js";
import { type Analysis, Refusal } from "./methodSupport.js";
import { findDynamicMemberAccesses } from "./semantics.js";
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
        .some((exported) => resolved(checker, exported) === resolved(checker, exportSymbol));
}

function resolved(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
    return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

/**
 * Refuses when an export of the module could be reached other than by a name that the language service finds: through
 * the module's namespace as a value, as after `import * as` or `import()`, or through a value of type `any`.
 */
export function checkExportIsOnlyUsedByName(
    { program, checker }: Analysis,
    workspace: Workspace,
    declaringFile: ts.SourceFile,
    exportedName: string,
) {
    const refusal = (node: ts.Node) =>
        new Refusal(
            "method-used-as-value",
            `The module that exports \`${exportedName}\` is used here as a whole value, or loaded in a way the tool can't follow, so the function could be reached without its name.`,
            node,
        );
    const sourceFiles = [...workspace.files.keys()]
        .map((fileName) => program.getSourceFile(fileName))
        .filter((sourceFile) => sourceFile !== undefined);
    const exposing = new Set([declaringFile.fileName]);
    const isExposing = (specifier: ts.Node | undefined) =>
        specifier !== undefined &&
        ts.isStringLiteralLike(specifier) &&
        exposing.has(workspace.resolveModule(specifier)?.resolvedFileName ?? "");
    // `export * from` passes the export on, also through several barrels.
    for (let size = 0; size !== exposing.size;) {
        size = exposing.size;
        for (const sourceFile of sourceFiles) {
            const passesOn = sourceFile.statements.some(
                (statement) =>
                    ts.isExportDeclaration(statement) &&
                    !statement.exportClause &&
                    isExposing(statement.moduleSpecifier),
            );
            if (passesOn) exposing.add(sourceFile.fileName);
        }
    }
    for (const sourceFile of sourceFiles) {
        const namespaces = new Set<ts.Symbol>();
        forEachDescendant(sourceFile, (node) => {
            if (ts.isNamespaceImport(node) && isExposing(node.parent.parent.moduleSpecifier)) {
                namespaces.add(checker.getSymbolAtLocation(node.name)!);
            } else if (ts.isNamespaceExport(node) && isExposing(node.parent.moduleSpecifier)) {
                throw refusal(node);
            } else if (ts.isExternalModuleReference(node) && isExposing(node.expression)) {
                throw refusal(node);
            } else if (ts.isCallExpression(node) && loadsAtRunTime(node) && isExposing(node.arguments[0])) {
                if (!takesMembersByName(node)) throw refusal(node);
            }
        });
        if (namespaces.size === 0) continue;
        forEachDescendant(sourceFile, (node) => {
            if (!ts.isIdentifier(node) || ts.isNamespaceImport(node.parent)) return;
            const symbol = ts.isShorthandPropertyAssignment(node.parent)
                ? checker.getShorthandAssignmentValueSymbol(node.parent)
                : ts.isExportSpecifier(node.parent)
                  ? checker.getExportSpecifierLocalTargetSymbol(node.parent)
                  : checker.getSymbolAtLocation(node);
            if (!symbol || !namespaces.has(symbol)) return;
            const { parent } = node;
            const namesAMember =
                (ts.isPropertyAccessExpression(parent) && parent.expression === node) ||
                (ts.isQualifiedName(parent) && parent.left === node) ||
                (ts.isElementAccessExpression(parent) &&
                    parent.expression === node &&
                    ts.isStringLiteralLike(parent.argumentExpression)) ||
                ts.isTypeQueryNode(parent);
            if (!namesAMember) throw refusal(node);
        });
    }
    const [access] = findDynamicMemberAccesses(program, workspace, checker, [exportedName]);
    if (access) {
        throw new Refusal(
            "dynamic-access-possible",
            `\`${exportedName}\` is accessed on a value of type \`any\` or \`unknown\`, which may be this module.`,
        );
    }
}

function loadsAtRunTime({ expression }: ts.CallExpression): boolean {
    return (
        expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(expression) && expression.text === "require")
    );
}

/** `(await import(…)).name` and `const { name } = await import(…)`, without a rest element. */
function takesMembersByName(load: ts.CallExpression): boolean {
    let value: ts.Node = load;
    while (ts.isAwaitExpression(value.parent) || ts.isParenthesizedExpression(value.parent)) value = value.parent;
    const { parent } = value;
    if (value === load && load.expression.kind === ts.SyntaxKind.ImportKeyword) return false;
    if (ts.isPropertyAccessExpression(parent)) return parent.expression === value;
    return (
        ts.isVariableDeclaration(parent) &&
        ts.isObjectBindingPattern(parent.name) &&
        parent.name.elements.every((element) => !element.dotDotDotToken)
    );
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
