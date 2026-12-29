import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import { parser } from "typescript-eslint";
import { CodeAndComments } from "../src/codeAndComments.js";
import { applyProtocolEdits, positionOf } from "../src/edits.js";
import { changeComment, removeComment } from "../src/index.js";
import { Workspace } from "../src/workspace.js";

/**
 * Removes and replaces every comment of the inputs of the test cases and of our own source, and compares the code with
 * another syntax tree than the refactorings do, that of ESLint.
 */
const repositoryRoot = path.resolve(__dirname, "../..");
/** The first deletes the comment. */
const newTexts = [undefined, "// Changed.", "/* Changed\n * on two lines. */"];
const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    allowJs: true,
    // Without the standard library each check takes milliseconds, and the errors are the same ones before and after.
    noLib: true,
    types: [],
};

/** The public type of the parser says nothing of its options and result. */
const parseForESLint = parser.parseForESLint as unknown as (
    text: string,
    options: object,
) => { ast: { comments: { range: [number, number] }[] } };

function parse(fileName: string, text: string) {
    const ecmaFeatures = { jsx: fileName.endsWith("x") };
    return parseForESLint(text, { filePath: fileName, range: true, comment: true, ecmaFeatures }).ast;
}

function codeOf(fileName: string, text: string): string {
    const ignored = new Set(["range", "loc", "parent", "comments", "tokens"]);
    return JSON.stringify(parse(fileName, text), (key, value: unknown) => {
        if (ignored.has(key)) return undefined;
        return typeof value === "bigint" ? String(value) : value;
    });
}

function emittedCodeOf(fileName: string, text: string): string {
    if (fileName.endsWith(".d.ts")) return "";
    return codeOf("emitted.jsx", ts.transpileModule(text, { fileName, compilerOptions: options }).outputText);
}

/**
 * The refusal codes of all edits, after checking those that succeed.
 * With `oneEditEach`, the new texts take turns, since each edit of a long file takes long.
 */
function refusalsOfEveryEdit(file: string, { oneEditEach = false } = {}): string[] {
    const text = fs.readFileSync(file, "utf8");
    const fileName = path.basename(file);
    let commentStarts: number[];
    try {
        commentStarts = parse(fileName, text).comments.map(({ range }) => range[0]);
    } catch {
        return [];
    }
    const read = CodeAndComments.read(fileName, text);
    assert.ok(read, file);
    const found = read.comments.filter((comment) => !comment.text.startsWith("#!")).map(({ start }) => start);
    assert.deepEqual(found, commentStarts, `Every comment of ${file} is found, and nothing else`);
    if (found.length === 0) return [];

    const workspace = Workspace.fromRelativeFiles("/project", new Map([[fileName, text]]), options);
    const [code, emitted] = [codeOf(fileName, text), emittedCodeOf(fileName, text)];
    const refusals: string[] = [];
    for (const [index, { start, end }] of read.wholeComments.entries()) {
        const range = { file: fileName, start: positionOf(text, start), end: positionOf(text, end) };
        for (const newText of oneEditEach ? [newTexts[index % newTexts.length]] : newTexts) {
            const request = { ...range, experimental: true };
            const result =
                newText === undefined
                    ? removeComment(workspace, request)
                    : changeComment(workspace, { ...request, newText });
            if (result.status === "refused") {
                refusals.push(result.reasons[0].code);
                continue;
            }
            const after = applyProtocolEdits(workspace, result.edits).get(workspace.absolutePath(fileName))!;
            const where = `${file}:${range.start.line} to ${newText ?? "nothing"}`;
            assert.equal(codeOf(fileName, after), code, where);
            assert.equal(emittedCodeOf(fileName, after), emitted, where);
        }
    }
    return refusals;
}

function sourceFilesIn(directory: string): string[] {
    return fs
        .readdirSync(directory, { withFileTypes: true, recursive: true })
        .filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name))
        .map((entry) => path.join(entry.parentPath, entry.name));
}

describe("Every comment can be removed and replaced", () => {
    test("in our own source, but for the `#!` line", () => {
        const files = sourceFilesIn(path.join(repositoryRoot, "src"));
        const refusals = files.flatMap((file) => refusalsOfEveryEdit(file, { oneEditEach: true }));
        assert.deepEqual(refusals, ["comment-read-by-language"]);
    });

    const casesRoot = path.join(repositoryRoot, "tests", "cases");
    for (const refactoring of fs.readdirSync(casesRoot).sort()) {
        test(`in the cases of ${refactoring}, or is refused for its place`, () => {
            const files = sourceFilesIn(path.join(casesRoot, refactoring)).filter((file) =>
                /[/\\]input[/\\]/.test(file),
            );
            const allowed = new Set([
                "code-would-change",
                "comment-read-by-language",
                "input-has-errors",
                "new-text-not-one-comment",
            ]);
            assert.deepEqual(
                files.flatMap((file) => refusalsOfEveryEdit(file)).filter((code) => !allowed.has(code)),
                [],
            );
        });
    }
});
