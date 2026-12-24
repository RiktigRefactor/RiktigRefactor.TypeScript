import assert from "node:assert/strict";
import { test } from "node:test";
import { rename, Workspace } from "../src/index.js";

const workspace = Workspace.fromRelativeFiles("/project", new Map([["main.ts", "const total = 1;\n"]]));
const request = { file: "main.ts", position: { line: 1, column: 7 }, newName: "sum" };

test("the library refuses a request that does not opt in to an experimental refactoring", () => {
    const result = rename(workspace, request);
    assert.equal(result.status, "refused");
    if (result.status === "refused") assert.equal(result.reasons[0].code, "experimental-refactoring");
});

test("the library runs a request that opts in", () => {
    assert.equal(rename(workspace, { ...request, experimental: true }).status, "success");
});
