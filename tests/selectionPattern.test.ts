import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.js";
import { resolveLocation, type RequestedLocation } from "../src/selectionPattern.js";
import { Workspace } from "../src/workspace.js";

const source = "var count = 0;\nexport const total = count + count;\n";

function resolve(location: Omit<RequestedLocation, "file">, kind: "cursor" | "range" = "cursor", text = source) {
    const workspace = Workspace.fromRelativeFiles("/project", new Map([["a.ts", text]]));
    return resolveLocation(workspace, { file: "a.ts", ...location }, kind);
}

const at = (line: number, column: number) => ({ line, column });

function codeOf(outcome: ReturnType<typeof resolve>) {
    if ("status" in outcome) return outcome.reasons[0].code;
    return "found";
}

test("a pattern with a group finds a cursor", () => {
    assert.deepEqual(resolve({ selectionPattern: "var (count) = 0;" }), {
        file: "a.ts",
        start: at(1, 5),
        end: at(1, 5),
    });
});

test("a pattern with a group finds a range", () => {
    assert.deepEqual(resolve({ selectionPattern: "total = (count \\+ count);" }, "range"), {
        file: "a.ts",
        start: at(2, 22),
        end: at(2, 35),
    });
});

test("the pattern alone must match exactly once, and take part with one group", () => {
    assert.equal(codeOf(resolve({ selectionPattern: "(nothing)" })), "pattern-not-found");
    assert.equal(codeOf(resolve({ selectionPattern: "(count)" })), "pattern-ambiguous");
    assert.equal(codeOf(resolve({ selectionPattern: "count" })), "invalid-selection-pattern");
    assert.equal(codeOf(resolve({ selectionPattern: "(var) (count)" })), "invalid-selection-pattern");
    assert.equal(codeOf(resolve({ selectionPattern: "(count" })), "invalid-selection-pattern");
    assert.equal(codeOf(resolve({ selectionPattern: "\\A(count)" })), "invalid-selection-pattern");
});

test("a group that is only part of a token does not name a cursor", () => {
    assert.equal(codeOf(resolve({ selectionPattern: "var (coun)t" })), "selection-pattern-mismatch");
});

test("with a position, the pattern must match the whole token there", () => {
    assert.equal(codeOf(resolve({ start: at(1, 7), selectionPattern: "count" })), "found");
    assert.equal(codeOf(resolve({ start: at(1, 5), selectionPattern: "coun" })), "selection-pattern-mismatch");
    assert.equal(codeOf(resolve({ start: at(1, 1), selectionPattern: "var" })), "found");
    assert.equal(codeOf(resolve({ start: at(1, 4), selectionPattern: "count" })), "selection-pattern-mismatch");
});

test("with a group, the context around the position must match too", () => {
    const pattern = "\\+ (count)";
    assert.equal(codeOf(resolve({ start: at(2, 30), selectionPattern: pattern })), "found");
    const mismatch = resolve({ start: at(2, 22), selectionPattern: pattern });
    assert.ok("status" in mismatch);
    assert.equal(mismatch.reasons[0].code, "selection-pattern-mismatch");
    assert.match(mismatch.reasons[0].message, /`count`.*It matches at 2:30\./);
});

test("with a range, the pattern must match the whole selection", () => {
    const range = { start: at(2, 22), end: at(2, 35) };
    for (const pattern of ["count \\+ count", "count.*count", "^.* (count \\+ count);$"])
        assert.equal(codeOf(resolve({ ...range, selectionPattern: pattern }, "range")), "found", pattern);
    for (const pattern of ["count", "count \\+", "count \\+ count;"])
        assert.equal(codeOf(resolve({ ...range, selectionPattern: pattern }, "range")), "selection-pattern-mismatch");
});

test("line breaks match as \\n, and a byte order mark is not part of the text", () => {
    const text = "\uFEFFconst a = 1;\r\nconst b = 2;\r\n";
    const found = resolve({ selectionPattern: "^(const a = 1;\\nconst b = 2;)$" }, "range", text);
    assert.deepEqual(found, { file: "a.ts", start: at(1, 2), end: at(2, 13) });
});

test("a lone carriage return matches as \\n", () => {
    const text = "const a = 1;\rconst b = 2;\r\n";
    const found = resolve({ selectionPattern: "1;\\n(const b = 2;)$" }, "range", text);
    assert.deepEqual(found, { file: "a.ts", start: at(1, 14), end: at(1, 26) });
});

test("the command line takes a pattern, to check a position or to give the location", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-pattern-"));
    fs.writeFileSync(path.join(directory, "tsconfig.json"), JSON.stringify({ files: ["a.ts"] }));
    fs.writeFileSync(path.join(directory, "a.ts"), source);
    const rename = (...location: string[]) => {
        let out = "";
        let err = "";
        const argv = ["rename", "--experimental", "--workspace", path.join(directory, "tsconfig.json")];
        argv.push("--file", "a.ts", "--new-name", "tally", ...location);
        const exitCode = main(argv, { out: (text) => (out += text), err: (text) => (err += text) });
        return { exitCode, out, err };
    };
    assert.equal(rename("--selection-pattern", "var (count) =").exitCode, 0);
    assert.equal(rename("--at", "1:5", "--selection-pattern", "count").exitCode, 0);
    const mismatch = rename("--at", "1:5", "--selection-pattern", "total");
    assert.equal(mismatch.exitCode, 1);
    assert.match(mismatch.err, /refused \(selection-pattern-mismatch\)/);
    for (const wrong of [["--from", "1:5", "--to", "1:10"], ["--at", "1:5", "--type-name", "T"], []]) {
        const result = rename(...wrong);
        assert.equal(result.exitCode, 2, wrong.join(" "));
        assert.match(result.err, /riktig-ts --help/);
    }
});

test("--range is two positions", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-range-"));
    fs.writeFileSync(path.join(directory, "tsconfig.json"), JSON.stringify({ files: ["a.ts"] }));
    fs.writeFileSync(path.join(directory, "a.ts"), source);
    const extract = (range: string) => {
        let err = "";
        const argv = ["extract-iife", "--experimental", "--workspace", path.join(directory, "tsconfig.json")];
        argv.push("--file", "a.ts", "--range", range);
        const exitCode = main(argv, { out: () => undefined, err: (text) => (err += text) });
        return { exitCode, err };
    };
    assert.equal(extract("2:22-2:35").exitCode, 0);
    const extra = extract("2:22-2:35-2:36");
    assert.equal(extra.exitCode, 2);
    assert.match(extra.err, /--range needs two positions/);
});
