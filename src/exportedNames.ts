import ts from "typescript";
import type { Workspace } from "./workspace.js";

/** How the modules of the workspace export a declaration, also those that pass it on, such as barrels. */
export interface ExportedNames {
    /** What the declaration is exported as, by any module: its name, the one after `as`, or `default`. */
    names: string[];
    /** The files whose module has the declaration as an export. */
    files: Set<string>;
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
    const target = declared && withoutAliases(checker, checker.getExportSymbolOfSymbol(declared));
    for (const fileName of target ? workspace.files.keys() : []) {
        const sourceFile = program.getSourceFile(fileName);
        const module = sourceFile && checker.getSymbolAtLocation(sourceFile);
        for (const exported of module ? checker.getExportsOfModule(module) : []) {
            if (withoutAliases(checker, exported) !== target) continue;
            names.add(exported.name);
            files.add(fileName);
        }
    }
    return { names: [...names], files };
}

export function withoutAliases(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
    return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}
