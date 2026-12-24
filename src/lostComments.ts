import ts from "typescript";
import { applyProtocolEdits, locationOf } from "./edits.js";
import type { Result, Warning } from "./protocol.js";
import { refuse } from "./results.js";
import type { Workspace } from "./workspace.js";

interface Comment {
    /** The comment without the indentation of its lines, which a move changes. */
    text: string;
    pos: number;
    end: number;
}

/** Comments that the compiler or a bundler acts on, so dropping one is not just a loss of documentation. */
const directivePattern = /^\/\/\/\s*<|@ts-|@jsx|__PURE__|sourceMappingURL/;

/**
 * Adds a `comment-lost` warning for each comment that the edits of a successful result drop.
 * Refuses instead when the comment is a directive.
 */
export function reportLostComments(workspace: Workspace, result: Result): Result {
    if (result.status !== "success") return result;
    const changed = applyProtocolEdits(workspace, result.edits);
    const remaining = new Map<string, number>();
    for (const [fileName, text] of changed) {
        for (const comment of commentsIn(fileName, text))
            remaining.set(comment.text, (remaining.get(comment.text) ?? 0) + 1);
    }
    const warnings: Warning[] = [];
    for (const fileName of changed.keys()) {
        for (const comment of commentsIn(fileName, workspace.files.get(fileName) ?? "")) {
            const count = remaining.get(comment.text) ?? 0;
            if (count > 0) {
                remaining.set(comment.text, count - 1);
                continue;
            }
            const site = { fileName, start: comment.pos, end: comment.end };
            if (directivePattern.test(comment.text)) {
                return refuse(
                    workspace,
                    "comment-would-be-lost",
                    "The change would delete a comment that is a directive to the compiler or a bundler.",
                    site,
                );
            }
            warnings.push({
                code: "comment-lost",
                message: "This comment is dropped.",
                location: locationOf(workspace, fileName, comment.pos, comment.end),
            });
        }
    }
    return { ...result, warnings: [...result.warnings, ...warnings] };
}

function commentsIn(fileName: string, text: string): Comment[] {
    const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
    const ranges = new Map<number, ts.CommentRange>();
    const visit = (node: ts.Node) => {
        // The text of JSX is not scanned for comments.
        if (node.kind !== ts.SyntaxKind.JsxText) {
            for (const range of ts.getLeadingCommentRanges(text, node.pos) ?? []) ranges.set(range.pos, range);
        }
        for (const range of ts.getTrailingCommentRanges(text, node.end) ?? []) ranges.set(range.pos, range);
        const isDocumentation = node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;
        if (!isDocumentation) node.getChildren(sourceFile).forEach(visit);
    };
    visit(sourceFile);
    return [...ranges.values()]
        .sort((a, b) => a.pos - b.pos)
        .map(({ pos, end }) => ({ pos, end, text: text.slice(pos, end).replace(/\r?\n[ \t]*/g, "\n") }));
}
