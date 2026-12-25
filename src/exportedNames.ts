import ts from "typescript";
import { isDestructuringTarget } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import { symbolsBoundBy } from "./verification.js";
import type { Workspace } from "./workspace.js";

/** How the modules of the workspace export a declaration, also those that pass it on, such as barrels. */
export interface ExportedNames {
    /** What the declaration is exported as, by any module: its name, the one after `as`, or `default`. */
    names: string[];
    /** The files whose module has the declaration as an export. */
    files: Set<string>;
    symbol: ts.Symbol | undefined;
}

export function exportedNamesOf(
    program: ts.Program,
    workspace: Workspace,
    declaration: ts.NamedDeclaration,
): ExportedNames {
    const checker = program.getTypeChecker();
    const names = new Set<string>();
    const files = new Set<string>();
    const declared = declaration.name && checker.getSymbolAtLocation(declaration.name);
    const symbol = declared && withoutAliases(checker, checker.getExportSymbolOfSymbol(declared));
    for (const fileName of symbol ? workspace.files.keys() : []) {
        const sourceFile = program.getSourceFile(fileName);
        const module = sourceFile && checker.getSymbolAtLocation(sourceFile);
        for (const exported of module ? checker.getExportsOfModule(module) : []) {
            if (withoutAliases(checker, exported) !== symbol) continue;
            names.add(exported.name);
            files.add(fileName);
        }
    }
    return { names: [...names], files, symbol };
}

export function withoutAliases(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
    return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

/**
 * The names that take the declaration from a module that exports it, such as in `module.total`. The language service
 * does not give all of them: not `module.default` for `export default total;`, and none for a value that only a type
 * assertion makes the module.
 */
export function findExportTakenFromModule(
    program: ts.Program,
    workspace: Workspace,
    declaration: ts.NamedDeclaration,
): ts.Node[] {
    const checker = program.getTypeChecker();
    const { names, symbol } = exportedNamesOf(program, workspace, declaration);
    const found: ts.Node[] = [];
    for (const fileName of names.length > 0 ? workspace.files.keys() : []) {
        forEachDescendant(program.getSourceFile(fileName)!, (node) => {
            if (!ts.isIdentifier(node) && !ts.isStringLiteralLike(node)) return;
            if (!names.includes(node.text) || !isTakenFromObject(node)) return;
            const symbols = ts.isIdentifier(node) ? symbolsBoundBy(checker, node) : [checker.getSymbolAtLocation(node)];
            if (symbols.some((candidate) => candidate && withoutAliases(checker, candidate) === symbol))
                found.push(node);
        });
    }
    return found;
}

function isTakenFromObject(name: ts.Node): boolean {
    const { parent } = name;
    if (ts.isPropertyAccessExpression(parent)) return parent.name === name;
    if (ts.isElementAccessExpression(parent)) return parent.argumentExpression === name;
    if (ts.isQualifiedName(parent)) return parent.right === name;
    if (ts.isBindingElement(parent)) return (parent.propertyName ?? parent.name) === name;
    return isDestructuringTarget(parent.parent);
}
