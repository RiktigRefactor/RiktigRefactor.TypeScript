import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { inlineFunction } from "../src/inlineFunction.js";
import type { Result } from "../src/protocol.js";
import { removeUnusedImport } from "../src/removeUnusedImport.js";
import { rename } from "../src/rename.js";
import { defaultCompilerOptions, Workspace } from "../src/workspace.js";

// These preconditions depend on compiler options or JavaScript files, which a case directory can't have.

function workspaceOf(files: Record<string, string>, compilerOptions: ts.CompilerOptions): Workspace {
    return Workspace.fromRelativeFiles("/project", new Map(Object.entries(files)), {
        ...defaultCompilerOptions,
        ...compilerOptions,
    });
}

function assertRefused(result: Result, code: string) {
    assert.equal(result.status, "refused", JSON.stringify(result, undefined, 2));
    if (result.status === "refused") assert.equal(result.reasons[0].code, code);
}

const importOfUnused = { file: "main.ts", position: { line: 1, column: 10 } };

test("Remove Unused Import in a JavaScript file: the compiler keeps the import, so its module runs", () => {
    const workspace = workspaceOf(
        { "main.js": 'import { unused } from "./side.js";', "side.js": "export const unused = 1;" },
        { allowJs: true },
    );

    const result = removeUnusedImport(workspace, { ...importOfUnused, file: "main.js" });

    assertRefused(result, "import-has-side-effects");
});

test("Remove Unused Import of a .ts specifier: Node.js can run the file without dropping the import", () => {
    const workspace = workspaceOf(
        { "main.ts": 'import { unused } from "./side.ts";', "side.ts": "export const unused = 1;" },
        { allowImportingTsExtensions: true },
    );

    assertRefused(removeUnusedImport(workspace, importOfUnused), "import-has-side-effects");
});

test("Remove Unused Import with erasableSyntaxOnly: Node.js can run the file without dropping the import", () => {
    const workspace = workspaceOf(
        { "main.ts": 'import { unused } from "./side.js";', "side.ts": "export const unused = 1;" },
        { erasableSyntaxOnly: true },
    );

    assertRefused(removeUnusedImport(workspace, importOfUnused), "import-has-side-effects");
});

test("Remove Unused Import with another binding left: the import stays, so its module still runs", () => {
    const workspace = workspaceOf(
        {
            "main.ts": 'import { unused, used } from "./side.ts";\nexport default used;',
            "side.ts": "export const unused = 1, used = 2;",
        },
        { allowImportingTsExtensions: true },
    );

    const result = removeUnusedImport(workspace, importOfUnused);

    assert.equal(result.status, "success", JSON.stringify(result, undefined, 2));
});

test("Inline Function outside strict mode: the call's code would not get the body's directive", () => {
    const source = 'function one() { "use strict"; return 1; }\nfunction run() { return one(); }';
    const workspace = workspaceOf({ "main.ts": source }, { strict: false, alwaysStrict: false });

    const result = inlineFunction(workspace, { file: "main.ts", position: { line: 2, column: 25 } });

    assertRefused(result, "not-inlinable");
});

test("Rename a name that a JavaScript file reads from a value without a type", () => {
    const workspace = workspaceOf(
        {
            "main.ts": "export function greet() {}\nexport class Greeter { greet() {} }",
            "use.js": 'const name = "./main.js"; const loaded = require(name); loaded.greet();',
        },
        { allowJs: true },
    );

    const ofMember = rename(workspace, { file: "main.ts", position: { line: 2, column: 24 }, newName: "salute" });
    const ofExport = rename(workspace, { file: "main.ts", position: { line: 1, column: 17 }, newName: "salute" });

    assertRefused(ofMember, "dynamic-access-possible");
    assertRefused(ofExport, "dynamic-access-possible");
});
