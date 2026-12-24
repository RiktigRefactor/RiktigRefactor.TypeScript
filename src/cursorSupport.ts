import ts from "typescript";
import { offsetOf } from "./edits.js";
import { Refusal, refusalResult } from "./methodSupport.js";
import { isAssignmentTarget } from "./semantics.js";
import type { Position, Result } from "./protocol.js";
import { RequestError, type Workspace } from "./workspace.js";

export function offsetOfCursor(workspace: Workspace, file: string, position: Position) {
    const fileName = workspace.absolutePath(file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new RequestError(`The file ${file} is not part of the workspace.`);
    const offset = offsetOf(text, position);
    if (offset === undefined) throw new RequestError(`The position is outside ${file}.`);
    return { fileName, text, offset };
}

/** Runs the refactoring, turning a thrown Refusal into a refused result. */
export function refusingWith(workspace: Workspace, body: () => Result): Result {
    try {
        return body();
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
}

export function trailerFor(workspace: Workspace, refactoring: string, fileName: string, position: Position): string {
    return `Refactor: ${refactoring} typescript ${workspace.relativePath(fileName)}:${position.line}:${position.column}`;
}

/** An import or export specifier (or clause) that names a symbol without using it; the node or its name. */
export function isImportOrExportName(node: ts.Node): boolean {
    const isSpecifier = (candidate: ts.Node) =>
        ts.isImportSpecifier(candidate) ||
        ts.isExportSpecifier(candidate) ||
        ts.isImportClause(candidate) ||
        ts.isNamespaceImport(candidate);
    return isSpecifier(node) || isSpecifier(node.parent);
}

/** `func.length`: it reads how many parameters there are, which is a limitation, and doesn't call or hand on `func`. */
export function isReadOfParameterCount(reference: ts.Node): boolean {
    const access = reference.parent;
    return (
        ts.isPropertyAccessExpression(access) &&
        access.expression === reference &&
        access.name.text === "length" &&
        !isAssignmentTarget(access) &&
        !ts.isDeleteExpression(access.parent)
    );
}

export function hasComment(text: string): boolean {
    return /\/\/|\/\*/.test(text);
}

/** The innermost node that starts at or before the offset and ends at or after it and satisfies the test. */
export function enclosingNode<T extends ts.Node>(
    sourceFile: ts.SourceFile,
    offset: number,
    test: (node: ts.Node) => node is T,
): T | undefined {
    let found: T | undefined;
    const visit = (node: ts.Node) => {
        if (offset < node.getStart(sourceFile) || offset > node.end) return;
        if (test(node)) found = node;
        ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    return found;
}

/** Offsets of line starts inside the node, other than the first line, that are not inside a string or template. */
export function removeIndentationEdits(
    fileName: string,
    sourceFile: ts.SourceFile,
    start: number,
    end: number,
    indentation: string,
): { fileName: string; start: number; end: number; newText: string }[] {
    const text = sourceFile.text;
    const literalRanges: [number, number][] = [];
    const visit = (node: ts.Node) => {
        if (
            ts.isStringLiteral(node) ||
            ts.isNoSubstitutionTemplateLiteral(node) ||
            ts.isTemplateLiteralToken(node) ||
            ts.isRegularExpressionLiteral(node)
        ) {
            literalRanges.push([node.getStart(sourceFile), node.end]);
        }
        ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    const edits: { fileName: string; start: number; end: number; newText: string }[] = [];
    let lineBegin = text.indexOf("\n", start);
    while (lineBegin !== -1 && lineBegin < end) {
        const lineStartOffset = lineBegin + 1;
        const insideLiteral = literalRanges.some(([from, to]) => lineStartOffset > from && lineStartOffset <= to);
        if (!insideLiteral && text.startsWith(indentation, lineStartOffset)) {
            edits.push({ fileName, start: lineStartOffset, end: lineStartOffset + indentation.length, newText: "" });
        }
        lineBegin = text.indexOf("\n", lineStartOffset);
    }
    return edits;
}
