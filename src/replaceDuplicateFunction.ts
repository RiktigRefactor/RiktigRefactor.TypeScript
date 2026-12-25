import ts from "typescript";
import { commitMessage, commitTrailer, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { isImportOrExportName, offsetOfCursor, refusingWith } from "./cursorSupport.js";
import { newlineOf } from "./expressionSupport.js";
import { checkExportIsOnlyUsedByName, isExportedFromItsModule, localExportSpecifiers } from "./moduleExports.js";
import {
    analyze,
    type Analysis,
    findReferences,
    movedRange,
    nameResolvesTo,
    Refusal,
    successResult,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import { visibleOutsideWarnings } from "./visibility.js";
import { findDirectEval } from "./semantics.js";
import type { Workspace } from "./workspace.js";

export interface ReplaceDuplicateFunctionRequest {
    file: string;
    /** The cursor is on the name of the duplicate, which is deleted. */
    position: Position;
    /**
     * The function to keep, declared next to the duplicate: a cursor on its declaration or on a use of it.
     * Its name is accepted too.
     */
    keep: KeepLocation | string;
}

/** A further location of a request; without a file, it is in the request's file. */
export interface KeepLocation {
    file?: string;
    start: Position;
    end?: Position;
}

export function replaceDuplicateFunction(workspace: Workspace, request: ReplaceDuplicateFunctionRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notDuplicate = (why: string, node?: ts.Node) => new Refusal("not-a-duplicate", why, node ?? identifier);
        const duplicate = identifier?.parent;
        if (
            !identifier ||
            !duplicate ||
            !ts.isFunctionDeclaration(duplicate) ||
            duplicate.name !== identifier ||
            !duplicate.body
        ) {
            throw notDuplicate("The cursor is not on the name of a function declaration with a body.");
        }
        const container = duplicate.parent;
        const isAskedFor = keptTest(workspace, analysis, request);
        const kept = (container as ts.Block).statements?.find(
            (statement): statement is ts.FunctionDeclaration =>
                ts.isFunctionDeclaration(statement) && statement !== duplicate && isAskedFor.matches(statement),
        );
        if (!kept?.body || !kept.name)
            throw notDuplicate(`There is no function ${isAskedFor.description} next to the duplicate.`);
        const duplicateSymbol = analysis.checker.getSymbolAtLocation(duplicate.name)!;
        const keptSymbol = analysis.checker.getSymbolAtLocation(kept.name)!;
        if ((duplicateSymbol.declarations ?? []).length !== 1 || (keptSymbol.declarations ?? []).length !== 1) {
            throw notDuplicate("A function has overloads or merged declarations.");
        }
        for (const declaration of [duplicate, kept]) {
            if (declaration.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword))
                throw notDuplicate("An ambient function only declares one that exists elsewhere.", declaration.name);
        }
        const isExported = isExportedFromItsModule(analysis, duplicate);
        const isExportModifier = duplicate.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
        if (isExportModifier && !ts.isSourceFile(container)) {
            throw notDuplicate(
                "The duplicate is a member of a namespace, whose uses the tool can't redirect.",
                duplicate.name,
            );
        }
        const shape = (declaration: ts.FunctionDeclaration) =>
            describe(declaration, declaration.name!.text, analysis.checker);
        if (shape(duplicate) !== shape(kept))
            throw notDuplicate("The two functions are not the same apart from their names.", duplicate.name);
        for (const [own, ownSymbol] of [
            [duplicate, duplicateSymbol],
            [kept, keptSymbol],
        ] as const) {
            forEachDescendant(own, (node) => {
                if (
                    !ts.isIdentifier(node) ||
                    node === own.name ||
                    analysis.checker.getSymbolAtLocation(node) !== ownSymbol
                )
                    return;
                if (!(ts.isCallExpression(node.parent) && node.parent.expression === node)) {
                    throw new Refusal(
                        "method-used-as-value",
                        "A function refers to itself other than by calling it, such as to keep state on the function object.",
                        node,
                    );
                }
            });
        }
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see names as text.");
        }
        const references = findReferences(analysis, workspace, duplicate);
        if (isExported) {
            const isDefault = ts.getCombinedModifierFlags(duplicate) & ts.ModifierFlags.Default;
            const exportedName = isDefault ? "default" : duplicate.name!.text;
            checkExportIsOnlyUsedByName(analysis, workspace, sourceFile, exportedName);
        }
        const specifiers = localExportSpecifiers(analysis, duplicate);
        const edits: TextEdit[] = [];
        const redirected: ts.Node[] = [...specifiers];
        // The duplicate stays exported, as another name of the function to keep.
        for (const specifier of specifiers) {
            const exportedAs = specifier.name.getText(sourceFile);
            const typeOnly = specifier.isTypeOnly ? "type " : "";
            edits.push({
                fileName,
                start: specifier.getStart(sourceFile),
                end: specifier.end,
                newText: typeOnly + exportAs(kept.name.text, exportedAs),
            });
        }
        for (const reference of references) {
            const call = reference.parent;
            // Imports and exports of the name go on to work, because the module still exports it.
            if (isExported && isImportOrExportName(reference)) continue;
            if (!ts.isIdentifier(reference)) {
                throw new Refusal("method-used-as-value", "The function is used by a string.", reference);
            }
            const file = reference.getSourceFile();
            if (isInside(reference, duplicate)) continue;
            if (file === sourceFile && ts.isExportAssignment(call) && !call.isExportEquals) {
                redirected.push(call);
                edits.push({
                    fileName,
                    start: call.getStart(sourceFile),
                    end: call.end,
                    newText: `export { ${kept.name.text} as default };`,
                });
                continue;
            }
            // In another file, a call of the export calls the function to keep; `ns.name()` too.
            const callee =
                file !== sourceFile && ts.isPropertyAccessExpression(call) && call.name === reference
                    ? call
                    : reference;
            if (!(ts.isCallExpression(callee.parent) && callee.parent.expression === callee)) {
                throw new Refusal(
                    "method-used-as-value",
                    "The function is used other than by a plain call, so its identity could be observed.",
                    reference,
                );
            }
            if (file !== sourceFile) {
                if (!isExported) {
                    throw new Refusal("method-used-as-value", "The function is used in another file.", reference);
                }
                continue;
            }
            if (!nameResolvesTo(analysis.checker, reference, kept.name.text, keptSymbol)) {
                throw new Refusal(
                    "binding-would-change",
                    `At this call, \`${kept.name.text}\` does not name the function to keep.`,
                    reference,
                );
            }
            edits.push({
                fileName,
                start: reference.getStart(sourceFile),
                end: reference.end,
                newText: kept.name.text,
            });
        }
        const range = movedRange(sourceFile, duplicate);
        let replacement = "";
        if (isExportModifier) {
            const isDefault = ts.getCombinedModifierFlags(duplicate) & ts.ModifierFlags.Default;
            const exportedAs = isDefault ? "default" : duplicate.name!.text;
            const isWholeLine = text[range.deleteEnd - 1] === "\n";
            replacement = `export { ${exportAs(kept.name.text, exportedAs)} };${isWholeLine ? newlineOf(text) : ""}`;
        }
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: replacement });
        const referencePositions = new Set(references.map((reference) => reference.getStart(sourceFile)));
        const isRedirected = (node: ts.Node) =>
            redirected.some((change) => node.getSourceFile() === sourceFile && isInside(node, change));
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence, candidate) => {
                // Uses of the export now reach the function to keep.
                const declarations = candidate.declarations ?? [];
                if (candidate === duplicateSymbol || declarations.some(isRedirected)) return "(unchecked)";
                const inDuplicate =
                    occurrence.fileName === fileName &&
                    occurrence.position >= range.deleteStart &&
                    occurrence.position < range.deleteEnd;
                const isReference = occurrence.fileName === fileName && referencePositions.has(occurrence.position);
                const isInRedirected = redirected.some(
                    (change) =>
                        occurrence.fileName === fileName &&
                        occurrence.position >= change.getStart(sourceFile) &&
                        occurrence.position < change.end,
                );
                return inDuplicate || isReference || isInRedirected ? "(unchecked)" : undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Replace \`${qualifiedName(duplicate)}\` with \`${qualifiedName(kept)}\``,
                "Replace Duplicate Method with Call",
                commitTrailer(workspace, "replace-duplicate-method", request),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [duplicate], "it removed"),
        );
    });
}

function exportAs(localName: string, exportedName: string): string {
    return localName === exportedName ? localName : `${localName} as ${exportedName}`;
}

/** Which function `keep` asks for: the one with that name, or the one that the location names. */
function keptTest(workspace: Workspace, analysis: Analysis, request: ReplaceDuplicateFunctionRequest) {
    const { keep } = request;
    if (typeof keep === "string") {
        return { description: `named ${keep}`, matches: (func: ts.FunctionDeclaration) => func.name?.text === keep };
    }
    const file = keep.file ?? request.file;
    const { fileName, offset } = offsetOfCursor(workspace, file, keep.start);
    const identifier = identifierAt(analysis.program.getSourceFile(fileName)!, offset);
    const declaration = identifier && analysis.checker.getSymbolAtLocation(identifier)?.valueDeclaration;
    return {
        description: `at ${file}:${keep.start.line}:${keep.start.column}`,
        matches: (func: ts.FunctionDeclaration) => func === declaration,
    };
}

function isInside(node: ts.Node, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}

/** A description of the function that is the same for two functions equal apart from their own names and comments. */
function describe(declaration: ts.FunctionDeclaration, ownName: string, checker: ts.TypeChecker): string {
    const ownSymbol = checker.getSymbolAtLocation(declaration.name!);
    const parts: string[] = [];
    const visit = (node: ts.Node) => {
        // Whether and how a function is exported is no part of what it does.
        if (node.kind === ts.SyntaxKind.ExportKeyword || node.kind === ts.SyntaxKind.DefaultKeyword) return;
        if (node === declaration.name) {
            parts.push("<name>");
            return;
        }
        if (ts.isIdentifier(node) && node.text === ownName && checker.getSymbolAtLocation(node) === ownSymbol) {
            parts.push("<self>");
            return;
        }
        if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) parts.push("id:" + node.text);
        else if (
            ts.isStringLiteralLike(node) ||
            ts.isNumericLiteral(node) ||
            ts.isRegularExpressionLiteral(node) ||
            ts.isTemplateLiteralToken(node)
        )
            parts.push(`lit:${node.kind}:${node.getText()}`);
        else if (node.getChildCount() === 0) parts.push(`k:${node.kind}`);
        else parts.push(`(${node.kind}`);
        ts.forEachChild(node, visit);
        if (
            !(
                ts.isIdentifier(node) ||
                ts.isPrivateIdentifier(node) ||
                ts.isStringLiteralLike(node) ||
                ts.isNumericLiteral(node)
            ) &&
            node.getChildCount() !== 0
        )
            parts.push(")");
    };
    visit(declaration);
    return parts.join(" ");
}
