import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { extractMethod } from "../src/extractMethod.js";
import type { Result } from "../src/protocol.js";
import { defaultCompilerOptions, Workspace } from "../src/workspace.js";

// These preconditions depend on compiler options, which a case directory can't set.

const newFunctionName = "h";

function extractFrom(source: string, compilerOptions: ts.CompilerOptions, fileName = "main.ts"): Result {
    const startMarker = "/*[*/";
    const endMarker = "/*]*/";
    const start = source.indexOf(startMarker);
    const withoutStart = source.replace(startMarker, "");
    const end = withoutStart.indexOf(endMarker);
    const text = withoutStart.replace(endMarker, "");
    const workspace = Workspace.fromRelativeFiles("/project", new Map([[fileName, text]]), {
        ...defaultCompilerOptions,
        ...compilerOptions,
    });
    return extractMethod(workspace, {
        file: fileName,
        start: { line: 1, column: start + 1 },
        end: { line: 1, column: end + 1 },
        newName: newFunctionName,
    });
}

function refusalCodeOf(result: Result): string {
    assert.equal(result.status, "refused", JSON.stringify(result, undefined, 2));
    if (result.status !== "refused") return "";
    return result.reasons[0].code;
}

test("a script file: a top-level function would be a global, so the function form is refused", () => {
    const script = "function invoice(price: number, qty: number) { return /*[*/price * qty/*]*/; }";

    const result = extractFrom(script, { moduleDetection: ts.ModuleDetectionKind.Legacy });

    assert.equal(refusalCodeOf(result), "not-a-module");
});

test("a script file: a static # method is no global, so the class form is not refused", () => {
    const script = "class Doubler { factor = 2; apply(value: number) { return /*[*/value * this.factor/*]*/; } }";

    const result = extractFrom(script, { moduleDetection: ts.ModuleDetectionKind.Legacy });

    assert.equal(result.status, "success", JSON.stringify(result, undefined, 2));
});

test("a target without # names: the class form is refused", () => {
    const module =
        "export class Doubler { factor = 2; apply(value: number) { return /*[*/value * this.factor/*]*/; } }";

    const result = extractFrom(module, { target: ts.ScriptTarget.ES5, ignoreDeprecations: "6.0" });

    assert.equal(refusalCodeOf(result), "class-not-supported");
});

test("a JSX file: the name the emitted code calls to create elements is refused", () => {
    const view = "declare const element: unknown; export function size(width: number) { return /*[*/width * 2/*]*/; }";

    const result = extractFrom(view, { jsx: ts.JsxEmit.React, jsxFactory: newFunctionName }, "main.tsx");

    assert.equal(refusalCodeOf(result), "runtime-protocol-name");
});

test("a JSX file: a local declaration of the name that creates elements is refused, as the new function would not see it", () => {
    const view = [
        "const React = { createElement: (tag: string, _properties: unknown) => 'module:' + tag };",
        "export function render() {",
        "    const React = { createElement: (tag: string, _properties: unknown) => 'local:' + tag };",
        "    return /*[*/<div />/*]*/;",
        "}",
    ].join(" ");

    const result = extractFrom(view, { jsx: ts.JsxEmit.React }, "main.tsx");

    assert.equal(refusalCodeOf(result), "needs-enclosing-scope");
});

test("a JSX child: a call there would be text, so the selection is refused", () => {
    const view = [
        "const React = { createElement: (tag: string, _properties: unknown, ..._children: unknown[]) => tag };",
        "export function render() {",
        "    return <div>/*[*/<span />/*]*/</div>;",
        "}",
    ].join(" ");

    const result = extractFrom(view, { jsx: ts.JsxEmit.React }, "main.tsx");

    assert.equal(refusalCodeOf(result), "invalid-selection");
});
