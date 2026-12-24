import * as fs from "node:fs";
import * as path from "node:path";
import { applyProtocolEdits } from "./edits.js";
import type { Edit } from "./protocol.js";
import { RequestError, type Workspace } from "./workspace.js";

/** Writes the edits of a successful result to disk. Nothing is written if any of the files can't be. */
export function writeEdits(workspace: Workspace, edits: readonly Edit[]) {
    const changed = applyProtocolEdits(workspace, edits);
    for (const fileName of changed.keys()) checkCanRewrite(workspace, fileName);
    for (const [fileName, text] of changed) fs.writeFileSync(fileName, text);
}

/** The text was read as UTF-8, so writing it back must not change the bytes that the edits don't touch. */
function checkCanRewrite(workspace: Workspace, fileName: string) {
    const name = workspace.relativePath(fileName);
    if (leadsOutside(workspace, fileName)) {
        throw new RequestError(
            `${name} is outside the workspace, through a symbolic link, so nothing was changed. Run the tool where the file is.`,
        );
    }
    try {
        fs.accessSync(fileName, fs.constants.W_OK);
    } catch {
        throw new RequestError(`${name} can't be written, so nothing was changed. Make it writable and retry.`);
    }
    if (!fs.readFileSync(fileName).equals(Buffer.from(workspace.files.get(fileName)!, "utf8"))) {
        throw new RequestError(
            `${name} is not UTF-8, or changed while the tool ran, so nothing was changed. Save it as UTF-8 and retry.`,
        );
    }
}

/** The workspace itself can be reached through a link, and a tsconfig can list files outside its directory. */
function leadsOutside(workspace: Workspace, fileName: string): boolean {
    const root = fs.realpathSync.native(workspace.root);
    const real = fs.realpathSync.native(fileName);
    const isWithoutLinks = real === path.resolve(root, workspace.relativePath(fileName));
    const fromRoot = path.relative(root, real);
    return !isWithoutLinks && (fromRoot.startsWith("..") || path.isAbsolute(fromRoot));
}
