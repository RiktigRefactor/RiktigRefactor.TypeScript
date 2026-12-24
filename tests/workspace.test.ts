import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { toForwardSlashes, Workspace } from "../src/workspace.js";

test("a file outside the workspace is read again after it changes on disk, as a long-running server needs", () => {
    const directory = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-workspace-")));
    const outside = path.join(directory, "outside.ts");
    fs.mkdirSync(path.join(directory, "project"));
    fs.writeFileSync(path.join(directory, "project", "tsconfig.json"), JSON.stringify({ files: ["a.ts"] }));
    fs.writeFileSync(path.join(directory, "project", "a.ts"), 'export { value } from "../outside";\n');
    const readOutside = () => {
        const workspace = Workspace.fromTsconfig(path.join(directory, "project", "tsconfig.json"));
        const program = workspace.createLanguageService().getProgram()!;
        return program.getSourceFile(toForwardSlashes(outside))!.text;
    };

    fs.writeFileSync(outside, "export const value = 1;\n");
    assert.equal(readOutside(), "export const value = 1;\n");
    fs.writeFileSync(outside, "export const value = 2;\n");
    assert.equal(readOutside(), "export const value = 2;\n");
});
