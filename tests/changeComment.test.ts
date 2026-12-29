import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import { isReadByLanguage, toolsThatReadComments, toolThatReads } from "../src/commentReaders.js";
import { applyProtocolEdits, positionOf } from "../src/edits.js";
import { changeComment, removeComment, runRequest } from "../src/index.js";
import type { Result } from "../src/protocol.js";
import { defaultCompilerOptions, Workspace } from "../src/workspace.js";

const repositoryRoot = path.resolve(__dirname, "../..");

/** Changes the comment, or removes it when there is no new text. */
function edit(text: string, comment: string, newText?: string, { file = "main.ts", options = {} } = {}) {
    const workspace = Workspace.fromRelativeFiles("/project", new Map([[file, text]]), {
        ...defaultCompilerOptions,
        ...options,
    });
    const start = text.indexOf(comment);
    assert.ok(start >= 0, "The comment is not in the text");
    const range = { file, start: positionOf(text, start), end: positionOf(text, start + comment.length) };
    const request = { ...range, experimental: true };
    const result =
        newText === undefined ? removeComment(workspace, request) : changeComment(workspace, { ...request, newText });
    return { workspace, result };
}

function textAfter(...request: Parameters<typeof edit>): string {
    const { workspace, result } = edit(...request);
    assert.equal(result.status, "success", JSON.stringify(result, undefined, 2));
    if (result.status !== "success") throw new Error("refused");
    return [...applyProtocolEdits(workspace, result.edits).values()][0];
}

function commitOf(result: Result) {
    assert.equal(result.status, "success", JSON.stringify(result, undefined, 2));
    if (result.status !== "success") throw new Error("refused");
    return result.commit;
}

function refusalOf(...request: Parameters<typeof edit>): string {
    const { result } = edit(...request);
    assert.equal(result.status, "refused", JSON.stringify(result, undefined, 2));
    return result.status === "refused" ? result.reasons[0].code : "";
}

describe("Layout", () => {
    test("line breaks become those of the file", () => {
        assert.equal(
            textAfter("let a = 1;\r\n// one\r\nlet b = 2;\r\n", "// one", "// two\n// three\r// four"),
            "let a = 1;\r\n// two\r\n// three\r\n// four\r\nlet b = 2;\r\n",
        );
    });

    test("a comment goes with its Windows line break", () => {
        assert.equal(textAfter("let a = 1;\r\n// one\r\nlet b = 2;\r\n", "// one"), "let a = 1;\r\nlet b = 2;\r\n");
    });

    test("a byte order mark stays", () => {
        assert.equal(textAfter("\uFEFF// one\nlet a = 1;\n", "// one"), "\uFEFFlet a = 1;\n");
        assert.equal(textAfter("\uFEFF// one\nlet a = 1;\n", "// one", "// 1\n// 2"), "\uFEFF// 1\n// 2\nlet a = 1;\n");
    });

    test("tabs stay, and a character of two code units is one column", () => {
        assert.equal(
            textAfter('{\n\tlet a = "😀"; // one\n}\n', "// one", "// 1\n// 2"),
            '{\n\tlet a = "😀"; // 1\n\t             // 2\n}\n',
        );
    });

    test("whitespace after a line comment goes with it", () => {
        assert.equal(
            textAfter("let a = 1; // one  \nlet b = 2;\n", "// one", "/* 1 */"),
            "let a = 1; /* 1 */\nlet b = 2;\n",
        );
        assert.equal(textAfter("let a = 1; // one  \nlet b = 2;\n", "// one"), "let a = 1;\nlet b = 2;\n");
    });

    test("whitespace at the ends of the range does not matter", () => {
        assert.equal(textAfter("let a = 1;\n  // one\nlet b = 2;\n", "\n  // one\n"), "let a = 1;\nlet b = 2;\n");
    });

    test("a file with only a comment becomes empty", () => {
        assert.equal(textAfter("// one\n", "// one"), "");
    });
});

test("a removal does not make `<!--`, which starts a comment in a script", () => {
    const text = "let a = 1;\nlet b = 2 </* than */!--a;\n";

    assert.equal(textAfter(text, "/* than */"), "let a = 1;\nlet b = 2 < !--a;\n");
});

test("half a character in the new text is refused", () => {
    assert.equal(refusalOf("// one\n", "// one", "// \uD83D"), "code-would-change");
});

test("the lines that `react-jsxdev` writes are not compared", () => {
    const text = "// one\nexport const a = <p />;\n";

    assert.equal(
        textAfter(text, "// one", "// 1\n// 2", { file: "a.tsx", options: { jsx: ts.JsxEmit.ReactJSXDev } }).split("\n")
            .length,
        4,
    );
});

describe("Where the compiler keeps JSX, it drops the empty expression that a removal leaves", () => {
    const options = { file: "a.tsx", options: { jsx: ts.JsxEmit.Preserve } };
    const element = (children: string) => `const p = 1;\nexport const a = <p>${children}</p>;\n`;

    test("which changes nothing beside an element, or on a line of its own at an end", () => {
        for (const [before, after] of [
            ["\n    {/* one */}\n    <p />\n", "\n    {}\n    <p />\n"],
            ["<p />{/* one */} text", "<p />{} text"],
            ["\n    text\n    {/* one */}\n", "\n    text\n    {}\n"],
        ])
            assert.equal(textAfter(element(before), "/* one */", undefined, options), element(after));
    });

    test("which would join two texts", () => {
        for (const children of [
            "one {/* one */} two",
            "\n    one\n    {/* one */}\n    two\n",
            "one {/* one */}{/* 2 */} two",
        ])
            assert.equal(refusalOf(element(children), "/* one */", undefined, options), "code-would-change", children);
    });

    test("which would trim a space at the end of a text", () => {
        assert.equal(refusalOf(element("one {/* one */}\n"), "/* one */", undefined, options), "code-would-change");
    });

    test("and a changed comment changes nothing", () => {
        assert.equal(
            textAfter(element("one {/* one */} two"), "/* one */", "/* 1 */", options),
            element("one {/* 1 */} two"),
        );
    });
});

test("@internal counts for the last comment before a parameter", () => {
    const text = "export function f(/** @internal */ /* one */ a: number) {\n    return a;\n}\n";

    assert.equal(refusalOf(text, "/* one */"), "comment-read-by-language");
    assert.match(textAfter(text, "/* one */", "/* 1 */"), /\/\* 1 \*\/ a: number/);
});

describe("Commit message", () => {
    const subjectOf = (text: string, comment = "// here") => commitOf(edit(text, comment).result).subject;

    test("the whole message, with a tool's comment", () => {
        const { subject, body, trailer } = commitOf(edit("let a = 1; // NOSONAR\n", "// NOSONAR", "// one").result);

        assert.equal(subject, ". c Change Comment in `main.ts`");
        assert.equal(
            body,
            "Behavior-preserving Change Comment.\nOther tools may be affected: warned tool-may-read-comment.",
        );
        assert.match(trailer, /^Refactor: change-comment typescript main\.ts:1:12-1:22 \{"newText":"\/\/ one"\}\n/);
    });

    test("an option that was not needed does not change the prefix", () => {
        const text = "// one\n";
        const workspace = Workspace.fromRelativeFiles("/project", new Map([["src/a.ts", text]]));
        const [start, end] = [positionOf(text, 0), positionOf(text, 6)];

        const result = removeComment(workspace, {
            file: "src/a.ts",
            start,
            end,
            experimental: true,
            allowCallerInfoChanges: true,
        });

        assert.equal(commitOf(result).subject, ". c Remove Comment in `src/a.ts`");
    });

    const subjects: Record<string, [text: string, place: string]> = {
        "a function below": ["// here\nexport function f() {}\n", "f"],
        "a method below with a decorator": [
            "declare const d: any;\nclass A {\n    // here\n    @d\n    m() {}\n}\n",
            "A.m",
        ],
        "a blank line between": ["// here\n\nfunction f() {}\n", "main.ts"],
        "a comment between": ["// here\n/* one */\nfunction f() {}\n", "main.ts"],
        "the first of several variables": ["// here\nexport const a = 1, b = 2;\n", "a"],
        "a member of an interface": ["interface A {\n    // here\n    b: number;\n}\n", "A.b"],
        "a member of an object of the module": ["const a = {\n    // here\n    b: 1,\n};\n", "a.b"],
        "a constructor below": ["class A {\n    // here\n    constructor() {}\n}\n", "A.constructor"],
        "a variable of a function below": ["function f() {\n    // here\n    const a = 1;\n    return a;\n}\n", "f"],
        "a function in a variable around": [
            "function f() {\n    const g = () => {\n        // here\n    };\n}\n",
            "f.g",
        ],
        "an enum around": ["enum A {\n    // here\n\n    B,\n}\n", "A"],
        "a comment after a member": ["class A {\n    a = 1; // here\n    b = 2;\n}\n", "A"],
    };
    for (const [name, [text, place]] of Object.entries(subjects)) {
        test(name, () => {
            assert.equal(subjectOf(text), `. c Remove Comment in \`${place}\``);
        });
    }
});

describe("Comments that something reads", () => {
    /** The rows of the table below the heading: the comment, and the second column. */
    const rowsBelow = (heading: string) => {
        const document = fs.readFileSync(path.join(repositoryRoot, "docs", "change-comment.md"), "utf8");
        const section = document.split(`\n## ${heading}\n`)[1].split("\n## ")[0];
        return [...section.matchAll(/^\| `(.+?)` \| (.+?) \| \[/gm)].map(([, comment, column]) => ({
            comment,
            column,
        }));
    };

    test("the docs list what the language reads", () => {
        const rows = rowsBelow("Comments that the language reads");
        assert.ok(rows.length > 20);
        for (const { comment, column } of rows) {
            const fileName = column.includes("JavaScript") ? "a.js" : "a.ts";
            assert.ok(isReadByLanguage(comment, { fileName, isBeforeCode: true }), comment);
            const isReadAfterCode = isReadByLanguage(comment, { fileName, isBeforeCode: false });
            if (column === "Before the code") assert.ok(!isReadAfterCode, comment);
        }
    });

    test("the docs list what other tools read, and every tool that a warning names", () => {
        const rows = rowsBelow("Comments that other tools read");
        for (const { comment, column } of rows) {
            assert.equal(toolThatReads(comment), column, comment);
            assert.equal(toolThatReads(`// why ${comment}`), comment.startsWith("/*!") ? undefined : column, comment);
        }
        assert.deepEqual([...new Set(rows.map(({ column }) => column))].sort(), [...toolsThatReadComments].sort());
    });

    test("words that only look like such comments", () => {
        const comments = [
            "// eslint is slow here",
            "// global state",
            "// region of the page",
            "// standard practice",
            "// falls through to the default font",
            "// the language of the user",
            "// see https://example.com/v8",
        ];
        for (const comment of comments) {
            assert.equal(toolThatReads(comment), undefined, comment);
            assert.ok(!isReadByLanguage(comment, { fileName: "a.ts", isBeforeCode: true }), comment);
        }
    });
});

describe("Interfaces", () => {
    function createProject() {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-comment-"));
        fs.writeFileSync(
            path.join(directory, "tsconfig.json"),
            '{ "compilerOptions": { "types": [] }, "files": ["a.ts"] }',
        );
        fs.writeFileSync(path.join(directory, "a.ts"), "// one\nexport const a = 1;\n");
        return { workspace: path.join(directory, "tsconfig.json"), file: path.join(directory, "a.ts") };
    }
    const cli = path.resolve(__dirname, "../src/cli.js");
    const run = (workspace: string, newText: string, input: string | Buffer) => {
        const place = ["--workspace", workspace, "--file", "a.ts", "--selection-pattern", "(// one)"];
        const args = [cli, "change-comment", ...place, "--new-text", newText, "--experimental", "--apply"];
        const environment = { ...process.env, RIKTIG_NO_UPDATE_CHECK: "1" };
        return spawnSync(process.execPath, args, { input, encoding: "utf8", env: environment });
    };

    test("`--new-text -` reads stdin", () => {
        const { workspace, file } = createProject();

        const { status, stderr } = run(workspace, "-", "// ett\n// två\n");

        assert.equal(status, 0, stderr);
        assert.equal(fs.readFileSync(file, "utf8"), "// ett\n// två\nexport const a = 1;\n");
    });

    test("stdin that is not UTF-8 is an error", () => {
        const { status, stderr } = run(createProject().workspace, "-", Buffer.from([0x2f, 0x2f, 0xe5]));

        assert.equal(status, 2);
        assert.match(stderr, /not UTF-8/);
    });

    test("an empty `--new-text` is refused, and suggests remove-comment", () => {
        const { status, stderr } = run(createProject().workspace, "", "");

        assert.equal(status, 1);
        assert.match(stderr, /new-text-not-one-comment.*\n.*remove-comment/);
    });

    test("a request without `newText` is an error", () => {
        const { workspace } = createProject();
        const location = { file: "a.ts", selectionPattern: "(// one)" };

        assert.throws(
            () => runRequest({ refactoring: "change-comment", workspace, location, options: { experimental: true } }),
            /`newText` is required/,
        );
    });
});
