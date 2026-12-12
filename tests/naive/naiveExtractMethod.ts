import { applyProtocolEdits } from "../../src/edits.js";
import { extractMethod } from "../../src/extractMethod.js";
import type { Position } from "../../src/protocol.js";
import type { Workspace } from "../../src/workspace.js";

/** Moves the selection with no preconditions, no write-back of assigned variables, and no verification. */
export function naiveExtractMethod(
    workspace: Workspace,
    file: string,
    start: Position,
    end: Position,
    newName: string,
): Map<string, string> {
    const result = extractMethod(workspace, { file, start, end, newName }, { naive: true });
    if (result.status !== "success") return new Map();
    return applyProtocolEdits(workspace, result.edits);
}
