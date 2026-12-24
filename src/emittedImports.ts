import ts from "typescript";
import { applyProtocolEdits } from "./edits.js";
import type { RefusalCode, Result } from "./protocol.js";
import { refuse } from "./results.js";
import type { Workspace } from "./workspace.js";

/**
 * Refuses a change after which a file loads other modules when it runs, or in another order.
 * The compiler drops an import that only types use, and a value of a `const enum` or a class in `implements` counts as
 * such a use; so any change of what uses an import can start or stop a module from running.
 * Compares what the compiler itself writes for the files, which is the only complete statement of its rules.
 */
export function checkEmittedImports(workspace: Workspace, result: Result, newName?: string): Result {
    if (result.status !== "success") return result;
    const changed = applyProtocolEdits(workspace, result.edits);
    const changedWorkspace = workspace.withChangedFiles(changed);
    const program = workspace.createLanguageService().getProgram()!;
    const changedProgram = changedWorkspace.createLanguageService().getProgram()!;
    for (const [fileName, text] of workspace.files) {
        // A new name can make a value of what only was a type for a file that imports or exports it again.
        const mayUseNewName = newName !== undefined && text.includes(newName) && /\b(import|export)\b/.test(text);
        if (!changed.has(fileName) && !mayUseNewName) continue;
        const before = modulesLoadedByEmittedCode(program, fileName);
        const after = modulesLoadedByEmittedCode(changedProgram, fileName);
        if (before.join("\n") === after.join("\n")) continue;
        const dropped = before.find((module) => !after.includes(module));
        const module = dropped ?? after.find((candidate) => !before.includes(candidate)) ?? after[0];
        let code: RefusalCode = "import-would-change-load-order";
        let message = `After the change, the compiler would keep the import of \`${module}\` in this file, which it drops now because only types use it; the module would start to run here, or at another time.`;
        if (dropped !== undefined) {
            code = "import-would-be-removed";
            message = `After the change, this file would use its import of \`${module}\` for types at most, so the compiler would drop the import and the module would stop running here.`;
        }
        return refuse(workspace, code, message, siteOfImport(program.getSourceFile(fileName)!, module));
    }
    return result;
}

function siteOfImport(sourceFile: ts.SourceFile, module: string) {
    const statement = sourceFile.statements.find(
        (candidate): candidate is ts.ImportDeclaration | ts.ExportDeclaration =>
            (ts.isImportDeclaration(candidate) || ts.isExportDeclaration(candidate)) &&
            candidate.moduleSpecifier !== undefined &&
            (candidate.moduleSpecifier as ts.StringLiteral).text === module,
    );
    const node: ts.Node = statement ?? sourceFile;
    return {
        fileName: sourceFile.fileName,
        start: node.getStart(sourceFile),
        end: statement ? node.end : node.getStart(sourceFile),
    };
}

/** The modules that the compiled file names in its imports, in order, whatever the module system. */
function modulesLoadedByEmittedCode(program: ts.Program, fileName: string): string[] {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile || sourceFile.isDeclarationFile || fileName.endsWith(".json")) return [];
    const modules: string[] = [];
    program.emit(sourceFile, (outputName, text) => {
        if (!/\.[cm]?jsx?$/.test(outputName)) return;
        const visit = (node: ts.Node) => {
            if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
            if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
                const [first] = node.arguments;
                if (node.expression.text === "require") add(first);
                if (first && ts.isArrayLiteralExpression(first) && node.expression.text === "define")
                    first.elements.forEach(add);
            }
            if (ts.isCallExpression(node) && node.expression.getText() === "System.register") {
                for (const argument of node.arguments)
                    if (ts.isArrayLiteralExpression(argument)) argument.elements.forEach(add);
            }
            // What a function loads, it loads when it is called.
            if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
        };
        visit(ts.createSourceFile(outputName, text, ts.ScriptTarget.Latest, true));
    });
    // The helpers of the compiler have no effects.
    return modules.filter((module) => module !== "tslib");

    function add(specifier: ts.Expression | undefined) {
        if (specifier && ts.isStringLiteralLike(specifier)) modules.push(specifier.text);
    }
}
