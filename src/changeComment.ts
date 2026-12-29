import type ts from "typescript";
import { CodeAndComments, type WholeComment } from "./codeAndComments.js";
import { layOutNewText, spanToDelete, spanToReplace } from "./commentLayout.js";
import { commentedDeclarationName } from "./commentedDeclaration.js";
import { toolThatReads } from "./commentReaders.js";
import { commitMessage, commitTrailer } from "./commitMessage.js";
import { offsetOfCursor, refusingWith } from "./cursorSupport.js";
import { EditMap, locationOf, offsetOf, type TextEdit } from "./edits.js";
import { emittedCode } from "./emittedCode.js";
import { Refusal, successResult } from "./methodSupport.js";
import type { Position, RefusalCode, Result, Warning } from "./protocol.js";
import { describeDiagnostic, findNewDiagnostics } from "./verification.js";
import { RequestError, type Workspace } from "./workspace.js";

export interface RemoveCommentRequest {
    file: string;
    /** The range is exactly one whole comment; whitespace at either end does not matter. */
    start: Position;
    end: Position;
}

export interface ChangeCommentRequest extends RemoveCommentRequest {
    /** The new comment with its delimiters, on one line or several. */
    newText: string;
}

export function changeComment(workspace: Workspace, request: ChangeCommentRequest): Result {
    return editComment(workspace, request, "Change Comment", (file, old) => [planChange(file, old, request.newText)]);
}

export function removeComment(workspace: Workspace, request: RemoveCommentRequest): Result {
    return editComment(workspace, request, "Remove Comment", planRemoval);
}

/** An edit of the file, and the new comment that it writes, if any. */
interface Plan {
    start: number;
    end: number;
    newText: string;
    newComment?: string;
}

/** Makes the first of the planned edits that leaves the code as it is. */
function editComment(
    workspace: Workspace,
    request: RemoveCommentRequest,
    title: "Change Comment" | "Remove Comment",
    plan: (file: CodeAndComments, comment: WholeComment) => Plan[],
): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.start);
    const endOffset = offsetOf(text, request.end);
    if (endOffset === undefined) throw new RequestError(`The position is outside ${request.file}.`);
    return refusingWith(workspace, () => {
        const file = CodeAndComments.read(fileName, text);
        if (!file) throw new Refusal("code-would-change", "The comments of the file could not be told from its code.");
        const comment = selectedComment(file, offset, endOffset);
        const refuse = refusalAt(file, comment);
        if (comment.parts.some((part) => part.isReadByLanguage)) throw refuse(...readByLanguage);
        const plans = plan(file, comment);
        const chosen = plans.find((candidate) => isSameCode(file, candidate));
        if (!chosen) {
            throw refuse(
                "code-would-change",
                "The compiler would read other code after the edit, such as where the line breaks of the comment end a statement.",
            );
        }
        checkOtherReaders(file, chosen, refuse);
        const edit: TextEdit = { fileName, start: chosen.start, end: chosen.end, newText: chosen.newText };
        checkCompiler(workspace, edit, refuse);

        const warnings = warningsAbout(workspace, file, comment, chosen.newComment);
        const place = commentedDeclarationName(file, comment) ?? workspace.relativePath(fileName);
        const name = title === "Change Comment" ? "change-comment" : "remove-comment";
        const trailer = commitTrailer(workspace, name, request);
        const commit = commitMessage(`${title} in \`${place}\``, title, trailer, undefined, "c");
        if (warnings.length > 0) commit.body += "\nOther tools may be affected: warned tool-may-read-comment.";
        return successResult(workspace, [edit], commit, warnings);
    });
}

type RefuseAtComment = (code: RefusalCode, message: string, suggestion?: string) => Refusal;

function refusalAt({ sourceFile }: CodeAndComments, { start, end }: WholeComment): RefuseAtComment {
    const site = { fileName: sourceFile.fileName, start, end };
    return (code, message, suggestion) => new Refusal(code, message, undefined, suggestion, site);
}

const readByLanguage = [
    "comment-read-by-language",
    "The compiler, a bundler or a runtime reads the old or the new comment, so the change could make another program of the code.",
] as const;

function selectedComment(file: CodeAndComments, from: number, to: number): WholeComment {
    const selected = file.text.slice(from, to);
    const start = from + selected.length - selected.trimStart().length;
    const end = start + selected.trim().length;
    const comment = file.wholeCommentAt(start);
    if (!comment) {
        const site = { fileName: file.sourceFile.fileName, start: from, end: to };
        const message = "The range does not start with a comment.";
        throw new Refusal("not-one-whole-comment", message, undefined, "Select exactly one whole comment.", site);
    }
    if (comment.start === start && comment.end === end) return comment;
    throw refusalAt(file, comment)(
        "not-one-whole-comment",
        `The range is not exactly one whole comment. The whole comment at its start is:\n${file.text.slice(comment.start, comment.end)}`,
        "Select all of it and nothing else. To keep some of its lines, use change-comment with them in the new text.",
    );
}

function planRemoval(file: CodeAndComments, comment: WholeComment): Plan[] {
    const { start, end, hasCodeAfter } = spanToDelete(file, comment);
    const withoutSpace = { start, end, newText: "" };
    return hasCodeAfter ? [withoutSpace, { start, end, newText: " " }] : [withoutSpace];
}

function planChange(file: CodeAndComments, old: WholeComment, requested: string): Plan {
    const refuse = refusalAt(file, old);
    if (requested.trim() === "") {
        throw refuse(
            "new-text-not-one-comment",
            "The new text is empty.",
            "To delete the comment, use remove-comment.",
        );
    }
    const newText = layOutNewText(requested, file, old);
    if (newText === file.text.slice(old.start, old.end))
        throw refuse("comment-unchanged", "The comment already has that text.");
    if (Buffer.from(newText).toString() !== newText)
        throw refuse("code-would-change", "The new text has half a character, which a file in UTF-8 can't hold.");
    const plan = { ...spanToReplace(file, old), newText, newComment: newText };
    const comment = CodeAndComments.read(file.sourceFile.fileName, textAfter(file, plan))?.wholeCommentAt(plan.start);
    if (comment?.start !== plan.start || comment.end !== plan.start + newText.length) {
        throw refuse(
            "new-text-not-one-comment",
            "The new text would not be one whole comment in the file: it has a line that is no comment, ends before its end or goes on in the code after it, forms one comment with those beside it, or has a line that a tool reads, which is a comment of its own.",
            "Give one block comment, or lines that all start with `//`, or all with `///`, in the same column.",
        );
    }
    if (comment.parts.some((part) => part.isReadByLanguage)) throw refuse(...readByLanguage);
    return plan;
}

function textAfter({ text }: CodeAndComments, { start, end, newText }: Plan): string {
    return text.slice(0, start) + newText + text.slice(end);
}

function isSameCode(file: CodeAndComments, plan: Plan): boolean {
    const text = textAfter(file, plan);
    // A comment to JavaScript that is not a module, although the compiler reads `<`, `!` and `--`.
    if (plan.newText === "" && text.slice(Math.max(0, plan.start - 3), plan.start + 3).includes("<!--")) return false;
    const changed = CodeAndComments.read(file.sourceFile.fileName, text);
    return changed !== undefined && changed.tree.join("\n") === file.tree.join("\n");
}

/** The comments that the language reads must stay the same, and apply to the same code. */
function checkOtherReaders(file: CodeAndComments, plan: Plan, refuse: RefuseAtComment) {
    const { start, end, newText } = plan;
    const changed = CodeAndComments.read(file.sourceFile.fileName, textAfter(file, plan))!;
    const before = file.commentsReadByLanguageOutside(start, end);
    const after = changed.commentsReadByLanguageOutside(start, start + newText.length);
    if (before.join("\n\n") === after.join("\n\n")) return;
    throw refuse(
        "comment-read-by-language",
        "After the edit, another comment that the compiler or a bundler reads, such as `// @ts-ignore`, would apply to other code.",
    );
}

/** The errors of the workspace, and the code that the compiler writes for the file, must stay the same. */
function checkCompiler(workspace: Workspace, edit: TextEdit, refuse: RefuseAtComment) {
    const { fileName, start, end, newText } = edit;
    const text = workspace.files.get(fileName)!;
    const editMap = new EditMap([edit]);
    const changed = workspace.withChangedFiles(new Map([[fileName, editMap.apply(fileName, text)]]));
    const back = new EditMap([{ fileName, start, end: start + newText.length, newText: text.slice(start, end) }]);
    const differences: ts.Diagnostic[] = [
        ...findNewDiagnostics(workspace, changed, editMap),
        ...findNewDiagnostics(changed, workspace, back),
    ];
    if (differences.length > 0) {
        const described = differences.map(describeDiagnostic).join("; ");
        throw refuse("would-introduce-errors", `The compiler would report other errors after the edit: ${described}`);
    }
    if (emittedCode(workspace, fileName) !== emittedCode(changed, fileName))
        throw refuse("code-would-change", "The compiler would write other code for the file after the edit.");
}

function warningsAbout(
    workspace: Workspace,
    { text, sourceFile }: CodeAndComments,
    { start, end }: WholeComment,
    newComment: string | undefined,
): Warning[] {
    const location = locationOf(workspace, sourceFile.fileName, start, end);
    const comments = { old: text.slice(start, end), new: newComment ?? "" };
    return Object.entries(comments).flatMap(([which, comment]) => {
        const tool = toolThatReads(comment);
        if (tool === undefined) return [];
        const message = `The ${which} comment is one that ${tool} may read: ${comment.split(/\r?\n/)[0]}`;
        return [{ code: "tool-may-read-comment", message, location }];
    });
}
