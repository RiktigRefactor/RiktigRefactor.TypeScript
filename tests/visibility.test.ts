import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { positionOf } from "../src/edits.js";
import {
    defaultCompilerOptions,
    extractObjectFromArguments,
    inlineVariable,
    makeMethodStatic,
    rename,
    replaceParameterWithValue,
    Workspace,
} from "../src/index.js";
import type { Result } from "../src/protocol.js";

// CommonJS, so that a file without imports and exports is a script.
const compilerOptions = { ...defaultCompilerOptions, module: ts.ModuleKind.CommonJS, moduleResolution: undefined };

function projectWith(files: Record<string, string>) {
    return Workspace.fromRelativeFiles("/project", new Map(Object.entries(files)), compilerOptions);
}

/** The cursor is just before `|`, in main.ts. */
function cursorIn(marked: string, otherFiles: Record<string, string> = {}) {
    const offset = marked.indexOf("|");
    const source = marked.replace("|", "");
    return {
        workspace: projectWith({ "main.ts": source, ...otherFiles }),
        request: { experimental: true, file: "main.ts", position: positionOf(source, offset) },
    };
}

function renameAt(marked: string, otherFiles?: Record<string, string>) {
    const { workspace, request } = cursorIn(marked, otherFiles);
    return rename(workspace, { ...request, newName: "renamed" });
}

function warningCodes(result: Result): string[] {
    assert.equal(result.status, "success", JSON.stringify(result));
    return result.status === "success" ? result.warnings.map((warning) => warning.code) : [];
}

const visible = ["visible-outside-workspace"];

const seenFromOutside: Record<string, string> = {
    "an exported function": "export function |total() {}",
    "a function exported by a list": "function |total() {}\nexport { total };",
    "a global of a script": "function |total() {}",
    "a method of an exported class": "export class Order { |total() {} }",
    "a static method of an exported class": "export class Order { static |total() {} }",
    "a parameter property of an exported class": "export class Order { constructor(public |total: number) {} }",
    "a member of an exported interface": "export interface Order { |total: number }",
    "a method of a class that an export returns": "class Order { |total() {} }\nexport const make = () => new Order();",
    "a method of a base of an exported class": "class Base { |total() {} }\nexport class Order extends Base {}",
    "a member of an exported namespace": "export namespace Shop { export function |total() {} }",
};

for (const [what, source] of Object.entries(seenFromOutside)) {
    test(`Rename warns for ${what}`, () => {
        assert.deepEqual(warningCodes(renameAt(source)), visible);
    });
}

const unseenFromOutside: Record<string, string> = {
    "a function that a module does not export": "export {};\nfunction |total() {}",
    "a method of a class that a module does not export": "export {};\nclass Order { |total() {} }",
    "a private method of an exported class": "export class Order { private |total() {} }",
    "a # method of an exported class": "export class Order { |#total() {} }",
    "a local of an exported function": "export function f() { const |total = 1; return total; }",
    "a parameter of an exported function": "export function f(|total: number) { return total; }",
};

for (const [what, source] of Object.entries(unseenFromOutside)) {
    test(`Rename does not warn for ${what}`, () => {
        const result = what.startsWith("a #")
            ? rename(cursorIn(source).workspace, { ...cursorIn(source).request, newName: "#renamed" })
            : renameAt(source);
        assert.deepEqual(warningCodes(result), []);
    });
}

test("Make Method Static warns for a method of an exported class", () => {
    const { workspace, request } = cursorIn("export class Order { |total() { return 1; } }");
    assert.deepEqual(warningCodes(makeMethodStatic(workspace, request)), visible);
});

test("Replace Parameter with Value warns for an exported function", () => {
    const { workspace, request } = cursorIn("export function f(|a: number) { return a; }\nf(1);");
    assert.deepEqual(warningCodes(replaceParameterWithValue(workspace, request)), visible);
});

test("Extract Object from Arguments warns for an exported function", () => {
    const { workspace, request } = cursorIn("export function |f(a: number, b: number) { return a + b; }\nf(1, 2);");
    const result = extractObjectFromArguments(workspace, { ...request, parameters: ["a", "b"], typeName: "Pair" });
    assert.deepEqual(warningCodes(result), visible);
});

test("Inline Variable warns when it removes a global of a script", () => {
    const { workspace, request } = cursorIn("const |total = 1;\nconsole.log(total);");
    assert.deepEqual(warningCodes(inlineVariable(workspace, request)), visible);
});
