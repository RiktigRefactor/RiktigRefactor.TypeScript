import { EditMap, type TextEdit } from "./edits.js";

const contextLines = 3;

/** A unified diff of the edits to one file. */
export function unifiedDiff(relativePath: string, oldText: string, edits: readonly TextEdit[]): string {
    if (edits.length === 0) return "";
    const newText = new EditMap(edits).apply(edits[0].fileName, oldText);
    const changes = lineChanges(splitLines(oldText), splitLines(newText));
    return `--- a/${relativePath}\n+++ b/${relativePath}\n` + hunks(changes);
}

function splitLines(text: string): string[] {
    const lines = text.split("\n");
    if (lines.at(-1) === "") lines.pop();
    return lines;
}

interface Line {
    mark: " " | "-" | "+";
    text: string;
}

/** The lines of both texts, marked by a longest common subsequence. */
function lineChanges(oldLines: readonly string[], newLines: readonly string[]): Line[] {
    let start = 0;
    while (start < oldLines.length && start < newLines.length && oldLines[start] === newLines[start]) start++;
    let end = 0;
    const most = Math.min(oldLines.length, newLines.length) - start;
    while (end < most && oldLines.at(-1 - end) === newLines.at(-1 - end)) end++;
    const before = oldLines.slice(start, oldLines.length - end);
    const after = newLines.slice(start, newLines.length - end);
    // common[i][j]: how many lines `before` from i and `after` from j have in common.
    const common = Array.from({ length: before.length + 1 }, () => new Int32Array(after.length + 1));
    for (let i = before.length - 1; i >= 0; i--) {
        for (let j = after.length - 1; j >= 0; j--) {
            common[i][j] =
                before[i] === after[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
        }
    }
    const unchanged = (text: string): Line => ({ mark: " ", text });
    const changes: Line[] = oldLines.slice(0, start).map(unchanged);
    let removed: Line[] = [];
    let added: Line[] = [];
    const flush = () => {
        for (const line of removed) changes.push(line);
        for (const line of added) changes.push(line);
        removed = [];
        added = [];
    };
    for (let i = 0, j = 0; i < before.length || j < after.length;) {
        if (before[i] === after[j] && i < before.length) {
            flush();
            changes.push(unchanged(before[i]));
            i++;
            j++;
        } else if (j >= after.length || (i < before.length && common[i + 1][j] >= common[i][j + 1])) {
            removed.push({ mark: "-", text: before[i++] });
        } else {
            added.push({ mark: "+", text: after[j++] });
        }
    }
    flush();
    for (const text of oldLines.slice(oldLines.length - end)) changes.push(unchanged(text));
    return changes;
}

/** Each run of changes with its context; runs that are close share a hunk. */
function hunks(changes: readonly Line[]): string {
    const ranges: { from: number; to: number }[] = [];
    changes.forEach((line, index) => {
        if (line.mark === " ") return;
        const from = Math.max(0, index - contextLines);
        const to = Math.min(changes.length, index + contextLines + 1);
        const previous = ranges.at(-1);
        if (previous && from <= previous.to) previous.to = to;
        else ranges.push({ from, to });
    });
    let output = "";
    let oldLine = 1;
    let newLine = 1;
    let index = 0;
    const advance = (line: Line) => {
        if (line.mark !== "+") oldLine++;
        if (line.mark !== "-") newLine++;
    };
    for (const { from, to } of ranges) {
        while (index < from) advance(changes[index++]);
        const lines = changes.slice(from, to);
        const oldCount = lines.filter((line) => line.mark !== "+").length;
        const newCount = lines.filter((line) => line.mark !== "-").length;
        output += `@@ -${oldLine},${oldCount} +${newLine},${newCount} @@\n`;
        for (const line of lines) output += `${line.mark}${line.text}\n`;
    }
    return output;
}
