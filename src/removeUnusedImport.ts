import ts from "typescript";
import { commitMessage } from "./commitMessage.js";
import { offsetOf, type TextEdit } from "./edits.js";
import {
    analyze,
    findReferences,
    movedRange,
    Refusal,
    refusalResult,
    successResult,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { identifierAt } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface RemoveUnusedImportRequest {
    file: string;
    position: Position;
}

export function removeUnusedImport(workspace: Workspace, request: RemoveUnusedImportRequest): Result {
    const fileName = workspace.absolutePath(request.file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new Error(`The file ${request.file} is not part of the workspace.`);
    const offset = offsetOf(text, request.position);
    if (offset === undefined) throw new Error(`The position is outside ${request.file}.`);
    const analysis = analyze(workspace);
    try {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const binding = identifier?.parent;
        if (
            !identifier ||
            !binding ||
            !(
                (ts.isImportClause(binding) && binding.name === identifier) ||
                (ts.isImportSpecifier(binding) && binding.name === identifier) ||
                (ts.isNamespaceImport(binding) && binding.name === identifier)
            )
        ) {
            throw new Refusal("not-an-import", "The cursor is not on the name an import binds.");
        }
        let declarationNode: ts.Node = binding;
        while (!ts.isImportDeclaration(declarationNode)) declarationNode = declarationNode.parent;
        const declaration = declarationNode;
        const clause = declaration.importClause!;
        if (declaration.attributes) {
            throw new Refusal("not-an-import", "An import with attributes is not changed.", declaration);
        }
        const options = workspace.compilerOptions;
        if (
            options.verbatimModuleSyntax ||
            options.preserveValueImports ||
            options.importsNotUsedAsValues === ts.ImportsNotUsedAsValues.Preserve
        ) {
            throw new Refusal(
                "import-has-side-effects",
                "The compiler keeps imports as written here, so removing one would stop its module from running.",
                declaration,
            );
        }
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const references = symbol?.declarations?.[0]
            ? findReferences(analysis, workspace, symbol.declarations[0] as ts.NamedDeclaration).filter(
                  (reference) => reference !== identifier && reference !== binding && reference.parent !== binding,
              )
            : [];
        if (references.length > 0) {
            throw new Refusal(
                "binding-is-used",
                `\`${identifier.text}\` is used, so its import is needed.`,
                references[0],
            );
        }
        const edits: TextEdit[] = [];
        const isOnlyBinding =
            (clause.name !== undefined ? 1 : 0) +
                (clause.namedBindings === undefined
                    ? 0
                    : ts.isNamespaceImport(clause.namedBindings)
                      ? 1
                      : clause.namedBindings.elements.length) ===
            1;
        let deleteFrom: number;
        let deleteTo: number;
        if (isOnlyBinding && isImportKeptWithoutUses(workspace.compilerOptions, declaration)) {
            throw new Refusal(
                "import-has-side-effects",
                "The import may be kept at run time although nothing uses it, so removing it would stop its module from running.",
                declaration,
            );
        }
        if (isOnlyBinding) {
            const range = movedRange(sourceFile, declaration);
            const comments = text.slice(declaration.getFullStart(), declaration.getStart(sourceFile));
            if (/\/\/|\/\*/.test(comments))
                throw new Refusal(
                    "comment-would-be-lost",
                    "The import has a comment that would be deleted.",
                    declaration,
                );
            deleteFrom = range.deleteStart;
            deleteTo = range.deleteEnd;
        } else if (ts.isImportClause(binding)) {
            deleteFrom = clause.name!.getStart(sourceFile);
            deleteTo = clause.namedBindings!.getStart(sourceFile);
        } else if (ts.isNamespaceImport(binding)) {
            deleteFrom = clause.name!.end;
            deleteTo = binding.end;
        } else {
            const elements = (clause.namedBindings as ts.NamedImports).elements;
            const index = elements.indexOf(binding);
            if (elements.length === 1) {
                deleteFrom = clause.name!.end;
                deleteTo = clause.namedBindings!.end;
            } else if (index < elements.length - 1) {
                deleteFrom = binding.getStart(sourceFile);
                deleteTo = elements[index + 1].getStart(sourceFile);
            } else {
                deleteFrom = elements[index - 1].end;
                deleteTo = binding.end;
            }
        }
        if (!isOnlyBinding && /\/\/|\/\*/.test(text.slice(deleteFrom, deleteTo))) {
            throw new Refusal("comment-would-be-lost", "Removing the binding would delete a comment.", binding);
        }
        edits.push({ fileName, start: deleteFrom, end: deleteTo, newText: "" });
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) =>
                occurrence.fileName === fileName &&
                occurrence.position >= declaration.getStart(sourceFile) &&
                occurrence.position < declaration.end
                    ? "(unchecked)"
                    : undefined,
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Remove Unused Import \`${identifier.text}\``,
                "Remove Unused Import",
                `Refactor: remove-unused-import typescript ${workspace.relativePath(fileName)}:${request.position.line}:${request.position.column}`,
            ),
        );
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
}

/** TypeScript drops an unused import only when it compiles a TypeScript file; Node.js, which only strips types, keeps it. */
function isImportKeptWithoutUses(options: ts.CompilerOptions, declaration: ts.ImportDeclaration): boolean {
    const isJavaScript = /\.[cm]?jsx?$/.test(declaration.getSourceFile().fileName);
    const specifier = (declaration.moduleSpecifier as ts.StringLiteral).text;
    const mayRunUncompiled =
        options.allowImportingTsExtensions === true ||
        options.erasableSyntaxOnly === true ||
        options.rewriteRelativeImportExtensions === true ||
        /\.[cm]?tsx?$/.test(specifier);
    return isJavaScript || mayRunUncompiled;
}
