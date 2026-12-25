import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.js";
import { unifiedDiff } from "../src/diff.js";
import { runRequest } from "../src/request.js";
import { RequestError } from "../src/workspace.js";
import { writeEdits } from "../src/writeEdits.js";

function createProject(files: Record<string, string>) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-"));
    for (const [name, text] of Object.entries({ "tsconfig.json": "{}", ...files }))
        fs.writeFileSync(path.join(directory, name), text);
    return directory;
}

function run(argv: string[]) {
    let out = "";
    let err = "";
    const exitCode = main(argv, { out: (text) => (out += text), err: (text) => (err += text) });
    return { exitCode, out, err };
}

function renameTotal(directory: string, ...more: string[]) {
    const workspace = path.join(directory, "tsconfig.json");
    const argv = ["rename", "--experimental", "--workspace", workspace, "--file", "a.ts", "--at", "1:14"];
    return run([...argv, "--new-name", "sum", "--json", ...more]);
}

const a = "export const total = 1;\n";

for (const [what, files] of [
    ["the file itself", { "a.ts": a + "export function f(a: number) {\n    return a +; }\n" }],
    ["a neighbouring file", { "a.ts": a, "b.ts": "export function f(a: number) {\n    return a +; }\n" }],
] as const) {
    test(`a syntax error in ${what} refuses with input-has-errors`, () => {
        const result = renameTotal(createProject(files));
        assert.equal(result.exitCode, 1, result.out + result.err);
        assert.match(result.out, /"code": "input-has-errors"/);
    });
}

test("a type error is no reason to refuse", () => {
    const result = renameTotal(createProject({ "a.ts": a + 'export const wrong: number = "x";\n' }));
    assert.equal(result.exitCode, 0, result.out + result.err);
});

for (const [what, spoil, message] of [
    [
        "changed",
        (file: string) => {
            fs.writeFileSync(file, a + "// more\n");
        },
        /changed while the tool ran/,
    ],
    [
        "was deleted",
        (file: string) => {
            fs.rmSync(file);
        },
        /a\.ts can't be written/,
    ],
] as const) {
    test(`nothing is written when a file ${what} meanwhile`, () => {
        const directory = createProject({ "a.ts": a, "b.ts": 'import { total } from "./a.js";\ntotal;\n' });
        const tsconfig = path.join(directory, "tsconfig.json");
        const location = { file: "a.ts", start: { line: 1, column: 14 } };
        const options = { experimental: true, newName: "sum" };
        const request = { refactoring: "rename", workspace: tsconfig, location, options };
        const { result, workspace } = runRequest(request);
        assert.ok(result.status === "success" && workspace);
        const other = fs.readFileSync(path.join(directory, "b.ts"), "utf8");
        spoil(path.join(directory, "a.ts"));
        assert.throws(
            () => {
                writeEdits(workspace, result.edits);
            },
            { constructor: RequestError, message },
        );
        assert.equal(fs.readFileSync(path.join(directory, "b.ts"), "utf8"), other);
    });
}

test("--apply --json does not report success when a file leads out of the workspace", () => {
    const elsewhere = createProject({ "lib.ts": a });
    const project = createProject({ "tsconfig.json": JSON.stringify({ include: ["shared"] }) });
    fs.symlinkSync(elsewhere, path.join(project, "shared"), "junction");
    const workspace = path.join(project, "tsconfig.json");
    const argv = ["rename", "--experimental", "--workspace", workspace, "--file", "shared/lib.ts", "--at", "1:14"];
    const result = run([...argv, "--new-name", "sum", "--json", "--apply"]);
    assert.equal(result.exitCode, 2, result.out + result.err);
    assert.equal(result.out, "");
    assert.match(result.err, /outside the workspace/);
});

test("a diff has only the changed lines and their context", () => {
    const lines = ["a", "total", "b", "c", "total", "d"];
    const text = lines.join("\n") + "\n";
    const rename = (line: number) => {
        const start = lines.slice(0, line).join("\n").length + 1;
        return { fileName: "f", start, end: start + "total".length, newText: "sum" };
    };
    assert.equal(
        unifiedDiff("f", text, [rename(1), rename(4)]),
        "--- a/f\n+++ b/f\n@@ -1,6 +1,6 @@\n a\n-total\n+sum\n b\n c\n-total\n+sum\n d\n",
    );
});

test("after a mistake on the command line, the error is the last thing but the hint to --help", () => {
    const result = run(["rename", "--nope"]);
    assert.equal(result.exitCode, 2);
    assert.match(result.err, /^Unknown option '--nope'[^\n]*\nRun riktig-ts --help for the usage\.\n$/);
});
