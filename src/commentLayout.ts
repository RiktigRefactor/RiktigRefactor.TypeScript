import type { CodeAndComments, WholeComment } from "./codeAndComments.js";

interface Span {
    start: number;
    end: number;
}

/** The new comment with its further lines in the column of the old one, and with the line breaks of the file. */
export function layOutNewText(newText: string, file: CodeAndComments, old: WholeComment): string {
    const [first, ...others] = newText.trim().split(/\r\n|[\n\r\u2028\u2029]/);
    const further = withoutCommonIndentation(others);
    const written = further.filter((line) => line !== "");
    const hasStars = first.startsWith("/*") && written.length > 0 && written.every((line) => line.startsWith("*"));
    let indentation = file.text.slice(file.startOfLine(old.firstLine), old.start).replace(/\S/gu, " ");
    if (hasStars) indentation += " ";
    const lineBreak = file.lineBreakOf(old.firstLine) || file.lineBreakOf(0) || "\n";
    return [first, ...further.map((line) => (line === "" ? "" : indentation + line))].join(lineBreak);
}

function withoutCommonIndentation(lines: readonly string[]): string[] {
    const indentations = lines.filter((line) => line.trim() !== "").map((line) => /^\s*/.exec(line)![0]);
    let common = indentations[0] ?? "";
    while (!indentations.every((indentation) => indentation.startsWith(common))) common = common.slice(0, -1);
    return lines.map((line) => (line.trim() === "" ? "" : line.slice(common.length)));
}

/** A line comment goes on to the end of its line, over the whitespace there. */
export function spanToReplace(file: CodeAndComments, { start, end, lastLine, isBlock }: WholeComment): Span {
    if (isBlock) return { start, end };
    return { start, end: file.endOfLine(lastLine) };
}

/** What to delete with the comment, and whether code comes after it on its line. */
export function spanToDelete(file: CodeAndComments, comment: WholeComment): Span & { hasCodeAfter: boolean } {
    const { firstLine, lastLine } = comment;
    if (file.isAloneOnItsLines(comment)) return { ...linesToDelete(file, comment), hasCodeAfter: false };
    const startOfLine = file.startOfLine(firstLine);
    const endOfLine = file.endOfLine(lastLine);
    const start = startOfLine + file.text.slice(startOfLine, comment.start).trimEnd().length;
    const end = endOfLine - file.text.slice(comment.end, endOfLine).trimStart().length;
    if (end === endOfLine) return { start, end, hasCodeAfter: false };
    const isFirstOnLine = file.isBlank(startOfLine, comment.start);
    if (isFirstOnLine) return { start: comment.start, end, hasCodeAfter: true };
    const needsNoSpace = "([".includes(file.text[start - 1]) || ")];,".includes(file.text[end]);
    if (needsNoSpace) return { start, end, hasCodeAfter: true };
    const hasSpaceAfter = end > comment.end;
    return { start: hasSpaceAfter ? start : comment.start, end: comment.end, hasCodeAfter: true };
}

/** The lines of the comment, and the smaller of the groups of blank lines around it, or both at an end of the file. */
function linesToDelete(file: CodeAndComments, comment: WholeComment): Span {
    const lastLineOfFile = file.lineCount - 1;
    let first = comment.firstLine;
    let last = comment.lastLine;
    while (first > 0 && file.isLineBlank(first - 1)) first--;
    while (last < lastLineOfFile && file.isLineBlank(last + 1)) last++;
    if (first > 0 && last < lastLineOfFile) {
        const hasMoreAfter = last - comment.lastLine >= comment.firstLine - first;
        if (hasMoreAfter) last = comment.lastLine;
        else first = comment.firstLine;
    }
    return { start: file.startOfLine(first), end: file.endWithLineBreak(last) };
}
