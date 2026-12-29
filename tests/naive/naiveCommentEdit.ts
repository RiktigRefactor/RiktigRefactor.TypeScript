import { offsetOf } from "../../src/edits.js";
import type { Position } from "../../src/protocol.js";
import type { Workspace } from "../../src/workspace.js";

/** Replaces the selection with the new text, or deletes it, whatever it is. */
export function naiveCommentEdit(
    workspace: Workspace,
    file: string,
    start: Position,
    end: Position,
    newText = "",
): Map<string, string> {
    const fileName = workspace.absolutePath(file);
    const text = workspace.files.get(fileName)!;
    return new Map([[fileName, text.slice(0, offsetOf(text, start)) + newText + text.slice(offsetOf(text, end))]]);
}
