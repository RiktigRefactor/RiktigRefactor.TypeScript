import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.js";

function createProject(): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-cli-"));
    fs.mkdirSync(path.join(directory, "src"));
    fs.writeFileSync(
        path.join(directory, "tsconfig.json"),
        JSON.stringify({
            compilerOptions: { strict: true, target: "es2023", module: "nodenext", types: [] },
            include: ["src"],
        }),
    );
    fs.writeFileSync(
        path.join(directory, "src", "order.ts"),
        "export function invoice(price: number, qty: number) {\n    const total = price * qty;\n    return total;\n}\n",
    );
    return directory;
}

function run(argv: string[]) {
    let out = "";
    let err = "";
    const exitCode = main(argv, { out: (text) => (out += text), err: (text) => (err += text) });
    return { exitCode, out, err };
}

test("skill prints the instructions for AI agents", () => {
    const result = run(["skill"]);
    assert.equal(result.exitCode, 0, result.err);
    assert.match(result.out, /^---\nname: riktig-ts\n/);
});

test("install prints instructions to install a stub skill that runs the skill command", () => {
    const result = run(["install"]);
    assert.equal(result.exitCode, 0, result.err);
    assert.equal(result.err, "");
    assert.equal(
        result.out,
        `# Install the riktig-ts skill

1. Ask the user: install it for this directory only, or globally?
1. Install a skill named \`riktig-ts\`, the way you (the AI agent) do it.
   Use everything below the line as its contents.

---

---
name: riktig-ts
description: Use when renaming, extracting, inlining, or moving TypeScript code. riktig-ts makes behavior-preserving refactorings, or refuses.
---

Run \`riktig-ts skill\` and follow what it prints.
`,
    );
});

const fakeEnvironment = () => ({ version: "1.2.3", operatingSystem: "TestOS 4.5", runtime: "TestRuntime 6.7" });

test("report-issue prints a draft issue body", () => {
    let out = "";
    const exitCode = main(["report-issue"], { out: (text) => (out += text), err: () => undefined }, fakeEnvironment);
    assert.equal(exitCode, 0);
    assert.equal(
        out,
        `<!--
Report a problem with riktig-ts 1.2.3 at
https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/issues/new/choose
or file this text with:
gh issue create --repo RiktigRefactor/RiktigRefactor.TypeScript --title "<one-line summary>" --body-file <this file>

Before filing:
- Cut the case down to a small standalone program that still shows the problem.
- Leave out code you may not share.
- AI agents: show the person the complete issue text, and file it only with their approval.
-->

### What kind of problem

<!-- Behavior change or wrong output, wrong or unhelpful refusal, or crash. -->

### Tool and environment

riktig-ts 1.2.3
TestOS 4.5
TestRuntime 6.7

### Command or request

### Minimal input

### What happened

### What you expected
`,
    );
});

test("report-issue reads the real version from package.json", () => {
    const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")) as {
        version: string;
    };
    const result = run(["report-issue"]);
    assert.ok(result.out.includes(`\nriktig-ts ${packageJson.version}\n`), result.out);
});

test("a missing tsconfig is an error in the request, not a bug", () => {
    let err = "";
    const exitCode = main(
        ["rename", "--experimental", "--workspace", "no-such-tsconfig.json", "--file", "a.ts"],
        { out: () => undefined, err: (text) => (err += text) },
        fakeEnvironment,
    );
    assert.equal(exitCode, 2);
    assert.doesNotMatch(err, /This is a bug/);
});

test("an unexpected error ends with how to report the bug", () => {
    const workspace = path.join(createProject(), "tsconfig.json");
    let err = "";
    const exitCode = main(
        [
            "rename",
            "--experimental",
            "--workspace",
            workspace,
            "--file",
            "src/order.ts",
            "--at",
            "2:11",
            "--new-name",
            "sum",
        ],
        {
            out: () => {
                throw new Error("boom");
            },
            err: (text) => (err += text),
        },
        fakeEnvironment,
    );
    assert.equal(exitCode, 2);
    assert.match(err, /^boom\nThis is a bug in riktig-ts 1\.2\.3\. To report it, run: riktig-ts report-issue\n$/);
});

test("rename prints a diff and leaves the file alone", () => {
    const project = createProject();
    const workspace = path.join(project, "tsconfig.json");
    const result = run([
        "rename",
        "--experimental",
        "--workspace",
        workspace,
        "--file",
        "src/order.ts",
        "--at",
        "2:11",
        "--new-name",
        "amount",
    ]);
    assert.equal(result.exitCode, 0, result.err);
    assert.match(result.out, /^- {4}const total = price \* qty;$/m);
    assert.match(result.out, /^\+ {4}const amount = price \* qty;$/m);
    assert.match(fs.readFileSync(path.join(project, "src", "order.ts"), "utf8"), /const total/);
});

test("extract-iife --apply writes the file", () => {
    const project = createProject();
    const workspace = path.join(project, "tsconfig.json");
    const result = run([
        "extract-iife",
        "--experimental",
        "--workspace",
        workspace,
        "--file",
        "src/order.ts",
        "--from",
        "2:19",
        "--to",
        "2:30",
        "--apply",
    ]);
    assert.equal(result.exitCode, 0, result.err);
    assert.match(
        fs.readFileSync(path.join(project, "src", "order.ts"), "utf8"),
        /const total = \(\(price: number, qty: number\): number => price \* qty\)\(price, qty\);/,
    );
});

test("extract-method --apply writes the file", () => {
    const project = createProject();
    const workspace = path.join(project, "tsconfig.json");
    const result = run([
        "extract-method",
        "--experimental",
        "--workspace",
        workspace,
        "--file",
        "src/order.ts",
        "--from",
        "2:19",
        "--to",
        "2:30",
        "--new-name",
        "computeTotal",
        "--apply",
    ]);
    assert.equal(result.exitCode, 0, result.err);
    assert.equal(
        fs.readFileSync(path.join(project, "src", "order.ts"), "utf8"),
        "export function invoice(price: number, qty: number) {\n    const total = computeTotal(price, qty);\n    return total;\n}\n\nfunction computeTotal(price: number, qty: number): number {\n    return price * qty;\n}\n",
    );
});

test("a refusal exits with 1 and prints the protocol result with --json", () => {
    const project = createProject();
    const workspace = path.join(project, "tsconfig.json");
    const result = run([
        "rename",
        "--experimental",
        "--workspace",
        workspace,
        "--file",
        "src/order.ts",
        "--at",
        "2:11",
        "--new-name",
        "price",
        "--json",
    ]);
    assert.equal(result.exitCode, 1);
    const parsed = JSON.parse(result.out);
    assert.equal(parsed.status, "refused");
    assert.equal(parsed.reasons[0].code, "conflicting-declaration");
});

function renameTotal(...flags: string[]) {
    const project = createProject();
    const workspace = path.join(project, "tsconfig.json");
    const location = ["--file", "src/order.ts", "--at", "2:11", "--new-name", "sum"];
    return run(["rename", "--experimental", "--workspace", workspace, ...location, ...flags]);
}

test("--json leaves commit out of the result without --commit-message", () => {
    const result = renameTotal("--json");

    assert.equal(result.exitCode, 0, result.err);
    assert.deepEqual(Object.keys(JSON.parse(result.out)), ["status", "workspaceRoot", "edits", "warnings"]);
});

test("--json with --commit-message has commit in the result", () => {
    const result = renameTotal("--json", "--commit-message");

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(JSON.parse(result.out).commit.subject, ". r Rename `invoice.total` -> `invoice.sum`");
});

test("--commit-message prints the message after the diff", () => {
    const result = renameTotal("--commit-message");

    assert.equal(result.exitCode, 0, result.err);
    const message = result.out.slice(result.out.indexOf("\n. r ") + 1);
    assert.equal(
        message.replace(/riktig-ts \S+/, "riktig-ts VERSION"),
        `. r Rename \`invoice.total\` -> \`invoice.sum\`

Behavior-preserving Rename across 1 file (2 references).

Refactor: rename typescript src/order.ts:2:11 {"newName":"sum"}
Refactor-Tool: riktig-ts VERSION
`,
    );
});

test("a usage error exits with 2", () => {
    const result = run(["rename"]);
    assert.equal(result.exitCode, 2);
    assert.match(result.err, /--workspace is required/);
});

test("make-method-static prints a diff", () => {
    const project = createProject();
    fs.writeFileSync(
        path.join(project, "src", "order.ts"),
        "export class Order {\n    price = 2;\n    total(qty: number) {\n        return this.price * qty;\n    }\n}\n",
    );
    const workspace = path.join(project, "tsconfig.json");
    const result = run([
        "make-method-static",
        "--experimental",
        "--workspace",
        workspace,
        "--file",
        "src/order.ts",
        "--at",
        "3:5",
    ]);
    assert.equal(result.exitCode, 0, result.err);
    assert.match(result.out, /^\+ {4}static total\(order: Order, qty: number\) \{$/m);
});

test("move-static-member prints a diff", () => {
    const project = createProject();
    fs.writeFileSync(
        path.join(project, "src", "order.ts"),
        "export class Pricing {}\n\nexport class Order {\n    static twice(value: number) {\n        return value * 2;\n    }\n}\n\nexport const run = () => Order.twice(2);\n",
    );
    const workspace = path.join(project, "tsconfig.json");
    const result = run([
        "move-static-member",
        "--experimental",
        "--workspace",
        workspace,
        "--file",
        "src/order.ts",
        "--at",
        "4:12",
        "--target",
        "src/order.ts#Pricing",
    ]);
    assert.equal(result.exitCode, 0, result.err);
    assert.match(result.out, /^\+export const run = \(\) => Pricing\.twice\(2\);$/m);
});

test("without --experimental it refuses before it loads the workspace", () => {
    const result = run(["rename", "--workspace", "no-such-tsconfig.json", "--json"]);
    assert.equal(result.exitCode, 1);
    const parsed = JSON.parse(result.out);
    assert.equal(parsed.reasons[0].code, "experimental-refactoring");
    assert.equal(parsed.reasons[0].suggestion, "Add --experimental.");
});

test("replace-duplicate-method takes the function to keep as --keep-at or as --keep", () => {
    for (const keep of [
        ["--keep-at", "1:10"],
        ["--keep", "half"],
    ]) {
        const project = createProject();
        fs.writeFileSync(
            path.join(project, "src", "order.ts"),
            "function half(a: number) { return a / 2; }\nfunction halve(a: number) { return a / 2; }\nexport const total = half(2) + halve(4);\n",
        );
        const workspace = path.join(project, "tsconfig.json");
        const location = ["--file", "src/order.ts", "--at", "2:10"];
        const result = run([
            "replace-duplicate-method",
            "--experimental",
            "--workspace",
            workspace,
            ...location,
            ...keep,
        ]);
        assert.equal(result.exitCode, 0, result.err);
        assert.match(result.out, /half\(2\) \+ half\(4\)/);
    }
});

for (const [argv, what] of [
    [["rename", "--no-such-option"], "an unknown option"],
    [["rename", "--new-name"], "an option without its value"],
    [["rename", "stray"], "a stray argument"],
] as const) {
    test(`${what} is a usage error, not a bug`, () => {
        let err = "";
        const exitCode = main(argv, { out: () => undefined, err: (text) => (err += text) }, fakeEnvironment);
        assert.equal(exitCode, 2);
        assert.match(err, /riktig-ts --help/);
        assert.doesNotMatch(err, /This is a bug/);
    });
}

for (const [what, location] of [
    ["a file outside the workspace", ["--file", "../elsewhere.ts", "--at", "1:1"]],
    ["a position outside the file", ["--file", "src/order.ts", "--at", "99:1"]],
] as const) {
    test(`${what} is an error in the request, not a bug`, () => {
        const directory = createProject();
        const tsconfig = path.join(directory, "tsconfig.json");
        for (const command of [["rename", "--new-name", "x"], ["inline-variable"], ["make-method-static"]]) {
            const result = run([...command, ...location, "--experimental", "--workspace", tsconfig]);
            assert.equal(result.exitCode, 2, result.err);
            assert.doesNotMatch(result.err, /This is a bug/);
        }
    });
}

/** Makes `shared` in the project a link to the directory, with a file `lib.ts` that the project uses. */
function linkShared(project: string, sharedDirectory: string) {
    fs.mkdirSync(sharedDirectory, { recursive: true });
    fs.writeFileSync(path.join(sharedDirectory, "lib.ts"), "export const total = 1;\n");
    // A junction, unlike a symbolic link, needs no special rights on Windows.
    fs.symlinkSync(sharedDirectory, path.join(project, "shared"), "junction");
    const main = 'import { total } from "../shared/lib.js";\nif (total !== 1) throw new Error();\n';
    fs.writeFileSync(path.join(project, "src", "z.ts"), main);
    const include = JSON.stringify({ include: ["src"] });
    fs.writeFileSync(path.join(project, "tsconfig.json"), include);
    const argv = ["rename", "--experimental", "--workspace", path.join(project, "tsconfig.json")];
    return run([...argv, "--file", "shared/lib.ts", "--at", "1:14", "--new-name", "sum", "--apply"]);
}

test("--apply writes nothing through a link that leads out of the workspace", () => {
    const project = createProject();
    const elsewhere = path.join(createProject(), "elsewhere");
    const result = linkShared(project, elsewhere);
    assert.equal(result.exitCode, 2, result.out + result.err);
    assert.match(result.err, /shared\/lib\.ts is outside the workspace, through a symbolic link/);
    assert.doesNotMatch(result.err, /This is a bug/);
    assert.match(fs.readFileSync(path.join(elsewhere, "lib.ts"), "utf8"), /const total/);
    assert.match(fs.readFileSync(path.join(project, "src", "z.ts"), "utf8"), /\{ total \}/);
});

test("--apply writes through a link that stays in the workspace", () => {
    const project = createProject();
    const result = linkShared(project, path.join(project, "packages", "lib"));
    assert.equal(result.exitCode, 0, result.out + result.err);
    assert.match(fs.readFileSync(path.join(project, "packages", "lib", "lib.ts"), "utf8"), /const sum/);
});

test("a file that the workspace has twice, through a link, is not changed", () => {
    const project = createProject();
    fs.mkdirSync(path.join(project, "real"));
    fs.writeFileSync(path.join(project, "real", "a.ts"), "export const total = 1;\n");
    fs.symlinkSync(path.join(project, "real"), path.join(project, "linked"), "junction");
    fs.writeFileSync(path.join(project, "tsconfig.json"), JSON.stringify({ include: ["src/z.ts", "linked"] }));
    fs.writeFileSync(path.join(project, "src", "z.ts"), 'export { total } from "../real/a.js";\n');
    const argv = ["rename", "--experimental", "--workspace", path.join(project, "tsconfig.json")];
    const result = run([...argv, "--file", "linked/a.ts", "--at", "1:14", "--new-name", "sum"]);
    assert.equal(result.exitCode, 1, result.out + result.err);
    assert.match(result.err, /are the same file, through a symbolic link/);
});

test("--apply leaves a file that is not UTF-8 as it is, and writes no other file", () => {
    const directory = createProject();
    const orderFile = path.join(directory, "src", "order.ts");
    const latinFile = path.join(directory, "src", "z.ts");
    fs.appendFileSync(orderFile, "export const rate = 1;\n");
    // 0xE9 is é in Latin-1 and is not UTF-8 on its own; writing the text back would change the string.
    const latin = Buffer.from('import { rate } from "./order.js";\nexport const cafe = ["caf\xe9", rate];\n', "latin1");
    fs.writeFileSync(latinFile, latin);
    const before = fs.readFileSync(orderFile);
    const argv = ["rename", "--experimental", "--workspace", path.join(directory, "tsconfig.json")];
    const result = run([...argv, "--file", "src/order.ts", "--at", "5:14", "--new-name", "tax", "--apply"]);
    assert.equal(result.exitCode, 2, result.out + result.err);
    assert.match(result.err, /not UTF-8/);
    assert.doesNotMatch(result.err, /This is a bug/);
    assert.deepEqual(fs.readFileSync(latinFile), latin);
    assert.deepEqual(fs.readFileSync(orderFile), before);
});

test("--commit-message says that the result relied on an allow option", () => {
    const project = createProject();
    const source = 'export const box = { totl: 1 };\nconsole.log((box as any)["totl"]);\n';
    fs.writeFileSync(path.join(project, "src", "order.ts"), source);
    const workspace = path.join(project, "tsconfig.json");
    const location = ["--file", "src/order.ts", "--at", "1:22"];

    const result = run([
        "rename",
        "--experimental",
        "--workspace",
        workspace,
        ...location,
        "--new-name",
        "total",
        "--allow-dynamic-access",
        "--commit-message",
    ]);

    assert.equal(result.exitCode, 0, result.err);
    assert.match(
        result.out,
        /\n! r Rename[^\n]*\n\n[^\n]*\nBehavior may change: relied on allowDynamicAccess; warned dynamic-access-possible, [^\n]*visible-outside-workspace\.\n/,
    );
});
