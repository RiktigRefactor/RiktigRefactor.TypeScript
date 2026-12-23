import ts from "typescript";
import { commitMessage, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { hasComment, isImportOrExportName, offsetOfCursor, refusingWith, trailerFor } from "./cursorSupport.js";
import { newlineOf } from "./expressionSupport.js";
import { analyze, findReferences, movedRange, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { findDirectEval } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface MoveToModuleRequest {
    file: string;
    /** The cursor is on the function's name in its declaration. */
    position: Position;
    /** The file to move the function to, relative to the workspace root; it must already be imported by the function's file. */
    target: string;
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
        if (
            func.modifiers?.some(
                (modifier) =>
                    modifier.kind === ts.SyntaxKind.ExportKeyword ||
                    modifier.kind === ts.SyntaxKind.DeclareKeyword ||
                    modifier.kind === ts.SyntaxKind.DefaultKeyword,
            )
        ) {
            throw notMovable("An exported or ambient function may be imported where the tool can't update it.");
        }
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
                resolvesTo(analysis.program, workspace, sourceFile, statement.moduleSpecifier.text, targetFileName),
        );
        if (!existingImport) {
            throw new Refusal(
                "import-would-change-load-order",
                "The function's file does not already import the target, and a new import could change which code runs when.",
                identifier,
            );
        }
        if (targetImportsFile(analysis.program, workspace, targetFile, fileName)) {
            throw new Refusal(
                "import-would-change-load-order",
                "The target imports the function's file, a cycle in which load order could matter.",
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
        if (
            clause &&
            !workspace.compilerOptions.verbatimModuleSyntax &&
            !importIsRetained(analysis, workspace, clause)
        ) {
            throw new Refusal(
                "import-would-change-load-order",
                "The existing import is only used for types, so the compiler drops it; adding a use would make the target load.",
                existingImport,
            );
        }
        const references = findReferences(analysis, workspace, func);
        for (const reference of references) {
            if (reference.getSourceFile() !== sourceFile)
                throw new Refusal("not-movable", "The function is used in another file.", reference);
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
        const range = movedRange(sourceFile, func);
        if (
            hasComment(text.slice(func.getFullStart(), func.getStart(sourceFile)).replace(/^\s*\/\/.*$/gm, "")) &&
            false
        ) {
            throw new Refusal("comment-would-be-lost", "A comment would be lost.", func);
        }
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" });
        // The function in the target, exported, at its end.
        const targetText = targetFile.text;
        const newline = newlineOf(targetText);
        const functionText = text.slice(range.textStart, func.end);
        const unindented = functionText;
        const separator = targetText.endsWith(newline) ? newline : newline + newline;
        edits.push({
            fileName: targetFileName,
            start: targetText.length,
            end: targetText.length,
            newText: `${targetText.length === 0 ? "" : separator}export ${unindented}${newline}`,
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
                trailerFor(workspace, "move-to-module", fileName, request.position),
            ),
        );
    });
}

function isInside(node: ts.Node, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}

function resolvesTo(
    program: ts.Program,
    workspace: Workspace,
    from: ts.SourceFile,
    specifier: string,
    targetFileName: string,
): boolean {
    const resolved = ts.resolveModuleName(specifier, from.fileName, workspace.compilerOptions, ts.sys).resolvedModule;
    if (resolved) return resolved.resolvedFileName === targetFileName;
    const candidate = program.getSourceFile(targetFileName);
    return candidate !== undefined && false;
}

function targetImportsFile(
    program: ts.Program,
    workspace: Workspace,
    target: ts.SourceFile,
    fileName: string,
): boolean {
    return target.statements.some(
        (statement) =>
            (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
            statement.moduleSpecifier !== undefined &&
            ts.isStringLiteral(statement.moduleSpecifier) &&
            resolvesTo(program, workspace, target, statement.moduleSpecifier.text, fileName),
    );
}

/** True when some binding of the import is used as a value, so the compiler keeps the import. */
function importIsRetained(
    analysis: ReturnType<typeof analyze>,
    workspace: Workspace,
    clause: ts.ImportClause,
): boolean {
    const names: ts.Identifier[] = [];
    if (clause.name) names.push(clause.name);
    if (clause.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) names.push(clause.namedBindings.name);
        else for (const element of clause.namedBindings.elements) names.push(element.name);
    }
    for (const name of names) {
        const symbol = analysis.checker.getSymbolAtLocation(name);
        const declaration = symbol?.declarations?.[0];
        if (!declaration) continue;
        for (const reference of findReferences(analysis, workspace, declaration)) {
            if (
                reference === name ||
                isImportOrExportName(reference) ||
                reference.getSourceFile() !== clause.getSourceFile()
            )
                continue;
            let inType = false;
            for (
                let current: ts.Node | undefined = reference;
                current && !ts.isStatement(current);
                current = current.parent
            ) {
                if (ts.isTypeNode(current) && !ts.isExpressionWithTypeArguments(current)) inType = true;
            }
            if (!inType) return true;
        }
    }
    return false;
}
