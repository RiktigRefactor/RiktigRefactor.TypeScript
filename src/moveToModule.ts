import ts from "typescript";
import { commitMessage, commitTrailer, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { offsetOfCursor, refusingWith } from "./cursorSupport.js";
import { newlineOf } from "./expressionSupport.js";
import {
    analyze,
    checkIsNotMocked,
    checkIsNotUsedByEmittedCode,
    findReferences,
    movedRange,
    Refusal,
    successResult,
    verifyEdits,
} from "./methodSupport.js";
import { checkMovedExportIsNotObserved, isExportedFromItsModule } from "./moduleExports.js";
import { isUsableBeforeItsModuleRan } from "./moduleGraph.js";
import type { Position, Result } from "./protocol.js";
import { findDirectEval } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import { visibleOutsideWarnings } from "./visibility.js";
import { checkFileRelativeCode } from "./callerInformation.js";
import type { Workspace } from "./workspace.js";

export interface MoveToModuleRequest {
    file: string;
    /** The cursor is on the function's name in its declaration. */
    position: Position;
    /** The file to move the function to, relative to the workspace root; it must already be imported by the function's file. */
    target: string;
    allowCallerInfoChanges?: boolean;
}

export function moveToModule(workspace: Workspace, request: MoveToModuleRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const func = identifier?.parent;
        const notMovable = (why: string, node?: ts.Node) => new Refusal("not-movable", why, node ?? identifier);
        if (
            !identifier ||
            !func ||
            !ts.isFunctionDeclaration(func) ||
            func.name !== identifier ||
            !func.body ||
            !ts.isSourceFile(func.parent)
        ) {
            throw notMovable("The cursor is not on the name of a top-level function declaration with a body.");
        }
        if (func.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword))
            throw notMovable("An ambient function only declares one that exists elsewhere.");
        const symbol = analysis.checker.getSymbolAtLocation(identifier)!;
        if ((symbol.declarations ?? []).length !== 1)
            throw notMovable("The function has overloads or merged declarations.");
        const targetFileName = workspace.absolutePath(request.target);
        const targetFile = analysis.program.getSourceFile(targetFileName);
        if (!targetFile || !workspace.files.has(targetFileName) || targetFile === sourceFile) {
            throw new Refusal(
                "target-not-found",
                "The target file does not exist in the workspace, or is the function's own file.",
            );
        }
        if (!ts.isExternalModule(targetFile)) throw new Refusal("not-a-module", "The target is not a module.");
        if (findDirectEval(analysis.program, workspace, new Set([fileName, targetFileName]))) {
            throw new Refusal("direct-eval", "A file calls eval directly, which can see names as text.");
        }
        const name = identifier.text;
        const targetNames = analysis.checker.getSymbolsInScope(
            targetFile,
            ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Namespace | ts.SymbolFlags.Alias,
        );
        if (targetNames.some((candidate) => candidate.name === name)) {
            throw new Refusal(
                "conflicting-declaration",
                `The target already declares or can see \`${name}\`.`,
                identifier,
            );
        }
        checkIsNotUsedByEmittedCode(analysis, targetFile, name, identifier, "Rename the function first.");
        // Everything the function names must mean the same in the target: only globals and its own declarations qualify.
        forEachDescendant(func, (node) => {
            if (!ts.isIdentifier(node)) return;
            const parent = node.parent;
            if (ts.isPropertyAccessExpression(parent) && parent.name === node) return;
            if (ts.isQualifiedName(parent) && parent.right === node) return;
            if (
                (ts.isPropertyAssignment(parent) ||
                    ts.isPropertySignature(parent) ||
                    ts.isMethodSignature(parent) ||
                    ts.isPropertyDeclaration(parent) ||
                    ts.isMethodDeclaration(parent)) &&
                parent.name === node
            )
                return;
            if (node === func.name) return;
            const target = analysis.checker.getSymbolAtLocation(node);
            if (!target) return;
            if (target === symbol) return;
            for (const declaration of target.declarations ?? []) {
                if (isInside(declaration, func)) continue;
                if (workspace.files.has(declaration.getSourceFile().fileName)) {
                    throw new Refusal(
                        "depends-on-module",
                        `The function uses \`${node.text}\`, declared in the workspace; moving it would need an import.`,
                        node,
                    );
                }
                const same = targetNames.find((candidate) => candidate.name === node.text);
                if (same && same !== target) {
                    throw new Refusal(
                        "binding-would-change",
                        `In the target, \`${node.text}\` would mean something else.`,
                        node,
                    );
                }
            }
        });
        const existingImport = sourceFile.statements.find(
            (statement): statement is ts.ImportDeclaration =>
                ts.isImportDeclaration(statement) &&
                ts.isStringLiteral(statement.moduleSpecifier) &&
                workspace.resolveModule(statement.moduleSpecifier)?.resolvedFileName === targetFileName,
        );
        if (!existingImport) {
            throw new Refusal(
                "import-would-change-load-order",
                "The function's file does not already import the target, and a new import could change which code runs when.",
                identifier,
            );
        }
        const clause = existingImport.importClause;
        if (clause?.isTypeOnly || existingImport.attributes)
            throw new Refusal(
                "import-would-change-load-order",
                "The existing import is type-only or has attributes.",
                existingImport,
            );
        const callerWarnings = checkFileRelativeCode(
            analysis.program,
            workspace,
            func,
            targetFile,
            request.allowCallerInfoChanges === true,
        );
        checkIsNotMocked(analysis, workspace, [fileName, targetFileName]);
        const references = findReferences(analysis, workspace, func);
        // The function's file goes on exporting an exported function, so other files can use it as before.
        const isExported = isExportedFromItsModule(analysis, func);
        for (const reference of references) {
            if (reference.getSourceFile() !== sourceFile && !isExported)
                throw new Refusal("not-movable", "The function is used in another file.", reference);
        }
        checkMovedExportIsNotObserved(analysis, workspace, func, targetFile, references);

        if (isUsableBeforeItsModuleRan(analysis.program, workspace, fileName)) {
            throw new Refusal(
                "import-would-change-load-order",
                "The function's file is in an import cycle, so the function could be called before the target has run.",
                identifier,
            );
        }

        const edits: TextEdit[] = [];
        // The import in the function's file.
        if (!clause) {
            edits.push({
                fileName,
                start: existingImport.moduleSpecifier.getStart(sourceFile),
                end: existingImport.moduleSpecifier.getStart(sourceFile),
                newText: `{ ${name} } from `,
            });
        } else if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
            throw new Refusal(
                "import-would-change-load-order",
                "The existing import is a namespace import; the tool would have to add a second import.",
                existingImport,
            );
        } else if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
            const elements = clause.namedBindings.elements;
            if (elements.length > 0)
                edits.push({ fileName, start: elements.at(-1)!.end, end: elements.at(-1)!.end, newText: `, ${name}` });
            else
                edits.push({
                    fileName,
                    start: clause.namedBindings.getStart(sourceFile) + 1,
                    end: clause.namedBindings.getStart(sourceFile) + 1,
                    newText: ` ${name} `,
                });
        } else if (clause.name) {
            edits.push({ fileName, start: clause.name.end, end: clause.name.end, newText: `, { ${name} }` });
        }
        const flags = ts.getCombinedModifierFlags(func);
        if (flags & ts.ModifierFlags.Export) {
            const exported = flags & ts.ModifierFlags.Default ? `${name} as default` : name;
            edits.push({
                fileName,
                start: existingImport.end,
                end: existingImport.end,
                newText: `${newlineOf(text)}export { ${exported} };`,
            });
        }
        const range = movedRange(sourceFile, func);
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" });
        // The function in the target, exported, at its end.
        const targetText = targetFile.text;
        const newline = newlineOf(targetText);
        const functionText = withoutExportModifiers(text, range.textStart, func);
        const separator = targetText.endsWith(newline) ? newline : newline + newline;
        edits.push({
            fileName: targetFileName,
            start: targetText.length,
            end: targetText.length,
            newText: `${targetText.length === 0 ? "" : separator}export ${functionText}${newline}`,
        });

        const referencePositions = new Set(references.map((reference) => reference.getStart(sourceFile)));
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence, candidate) => {
                if (candidate === symbol) return "(unchecked)";
                if (
                    occurrence.fileName === fileName &&
                    occurrence.position >= range.deleteStart &&
                    occurrence.position < range.deleteEnd
                )
                    return "(unchecked)";
                if (occurrence.fileName === fileName && referencePositions.has(occurrence.position))
                    return "(unchecked)";
                return undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Move \`${qualifiedName(func)}\` to Module \`${request.target}\``,
                "Move to Module",
                commitTrailer(workspace, "move-to-module", request),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [func], "it declared in another module").concat(
                callerWarnings,
            ),
        );
    });
}

/** The function's text from `start`, with its comments but without `export` and `default`. */
function withoutExportModifiers(text: string, start: number, func: ts.FunctionDeclaration): string {
    const modifiers = func.modifiers ?? [];
    const isOfExport = (modifier: ts.ModifierLike) =>
        modifier.kind === ts.SyntaxKind.ExportKeyword || modifier.kind === ts.SyntaxKind.DefaultKeyword;
    let result = "";
    let copiedTo = start;
    for (const modifier of modifiers.filter(isOfExport)) {
        result += text.slice(copiedTo, modifier.getStart());
        copiedTo = modifier.end;
        while (/\s/.test(text[copiedTo])) copiedTo++;
    }
    return result + text.slice(copiedTo, func.end);
}

function isInside(node: ts.Node, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}
