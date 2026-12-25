import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { main } from "../src/cli.js";

const order = "export function total(price: number) {\n    const count = price + 1;\n    return count;\n}\n";
const orderAfterRename = order.replaceAll("count", "sum");
const tsconfig = JSON.stringify({ compilerOptions: { strict: true, types: [] }, include: ["src"] });

interface Repository {
    top: string;
    /** The directory of the tsconfig. */
    workspace: string;
}

function git(directory: string, ...args: string[]): string {
    return execFileSync("git", args, { cwd: directory, encoding: "utf8", stdio: "pipe" });
}

function write(directory: string, file: string, text: string) {
    fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
    fs.writeFileSync(path.join(directory, file), text);
}

function read(directory: string, file: string) {
    return fs.readFileSync(path.join(directory, file), "utf8");
}

function setForTest(context: TestContext, name: string, value: string) {
    const before = process.env[name];
    process.env[name] = value;
    context.after(() => {
        if (before === undefined) Reflect.deleteProperty(process.env, name);
        else process.env[name] = before;
    });
}

function temporaryDirectory(context: TestContext): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-commit "));
    context.after(() => {
        fs.rmSync(directory, { recursive: true, force: true });
    });
    return directory;
}

function configure(directory: string) {
    git(directory, "config", "user.name", "Test");
    git(directory, "config", "user.email", "test@example.com");
    git(directory, "config", "commit.gpgsign", "false");
    git(directory, "config", "core.autocrlf", "false");
}

function commitAll(directory: string, message = "first") {
    git(directory, "add", "--all");
    git(directory, "commit", "-q", "-m", message);
}

/** A committed project, at the root of the repository unless `below` names a directory. */
function createRepository(context: TestContext, { below = ".", file = "src/order.ts", text = order } = {}): Repository {
    const top = temporaryDirectory(context);
    const workspace = path.join(top, below);
    git(top, "init", "-q", "-b", "main");
    configure(top);
    write(workspace, "tsconfig.json", tsconfig);
    write(workspace, file, text);
    write(top, "notes.txt", "committed\n");
    commitAll(top);
    return { top, workspace };
}

function renameCountToSum(workspace: string, { file = "src/order.ts", flags = ["--commit"] } = {}) {
    let out = "";
    let err = "";
    const where = ["--workspace", path.join(workspace, "tsconfig.json"), "--file", file];
    const what = ["--selection-pattern", "const (count)", "--new-name", "sum", "--experimental"];
    const exitCode = main(["rename", ...where, ...what, ...flags], {
        out: (text) => (out += text),
        err: (text) => (err += text),
    });
    return { exitCode, out, err };
}

const subject = ". r Rename `total.count` -> `total.sum`";
const lastSubject = (directory: string) => git(directory, "log", "-1", "--format=%s").trim();
const committedFiles = (directory: string) =>
    git(directory, "-c", "core.quotePath=false", "show", "--name-only", "--format=", "HEAD").trim();
const status = (directory: string) => git(directory, "status", "--porcelain", "--untracked-files=all");

/** The exit code is 1, nothing is written and nothing is committed. */
function assertRefused({ top, workspace }: Repository, code: string, message: RegExp) {
    const head = git(top, "rev-parse", "HEAD");
    const before = read(workspace, "src/order.ts");

    const result = renameCountToSum(workspace);

    assert.equal(result.exitCode, 1, result.out + result.err);
    assert.match(result.err, new RegExp(`refused \\(${code}\\)`));
    assert.match(result.err, message);
    assert.equal(read(workspace, "src/order.ts"), before);
    assert.equal(git(top, "rev-parse", "HEAD"), head);
}

function addPreCommitHook({ top }: Repository, script: string) {
    write(top, ".git/hooks/pre-commit", `#!/bin/sh\n${script}\n`);
    fs.chmodSync(path.join(top, ".git/hooks/pre-commit"), 0o755);
}

test("--commit applies the change and commits it with the generated message", (context) => {
    const { top, workspace } = createRepository(context);

    const result = renameCountToSum(workspace);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(read(workspace, "src/order.ts"), orderAfterRename);
    assert.equal(committedFiles(top), "src/order.ts");
    assert.equal(status(top), "");
    const message = git(top, "log", "-1", "--format=%B").trimEnd();
    assert.ok(result.out.includes(`${message}\n`), result.out);
    assert.equal(lastSubject(top), subject);
    assert.match(message, /\nRefactor: rename typescript .*\nRefactor-Tool: riktig-ts /s);
});

test("--commit leaves other changes, staged, unstaged and untracked, as they were", (context) => {
    const { top, workspace } = createRepository(context);
    write(top, "staged.txt", "x\n");
    git(top, "add", "staged.txt");
    write(top, "notes.txt", "changed\n");
    write(top, "untracked.txt", "x\n");

    assert.equal(renameCountToSum(workspace).exitCode, 0);

    assert.equal(committedFiles(top), "src/order.ts");
    assert.equal(status(top), " M notes.txt\nA  staged.txt\n?? untracked.txt\n");
});

const changesOfTheEditedFile: [string, (repository: Repository) => void][] = [
    [
        "an unstaged change",
        ({ top }) => {
            write(top, "src/order.ts", `${order}// mine\n`);
        },
    ],
    [
        "a staged change",
        ({ top }) => {
            write(top, "src/order.ts", `${order}// mine\n`);
            git(top, "add", "src/order.ts");
        },
    ],
    [
        "no history",
        ({ top }) => {
            git(top, "rm", "-q", "--cached", "src/order.ts");
            git(top, "commit", "-q", "-m", "untrack");
        },
    ],
    [
        "a change while git ignores the file",
        ({ top }) => {
            git(top, "rm", "-q", "--cached", "src/order.ts");
            write(top, ".gitignore", "order.ts\n");
            commitAll(top, "ignore");
        },
    ],
    [
        "a change that git was told to assume away",
        ({ top }) => {
            git(top, "update-index", "--assume-unchanged", "src/order.ts");
            write(top, "src/order.ts", `${order}// mine\n`);
        },
    ],
];

for (const [name, change] of changesOfTheEditedFile) {
    test(`--commit is refused when the file to edit has ${name}`, (context) => {
        const repository = createRepository(context);
        change(repository);
        assertRefused(repository, "uncommitted-changes", /src\/order\.ts/);
    });
}

const changesOfOtherBuildFiles: [string, string, string][] = [
    ["a new source file", "src/new.ts", "export const one = 1;\n"],
    ["a changed tsconfig", "tsconfig.json", `${tsconfig}\n`],
    ["a new package.json", "package.json", "{}\n"],
    ["a source file that the workspace does not list", "scripts/tool.js", "const one = 1;\n"],
];

for (const [name, file, text] of changesOfOtherBuildFiles) {
    test(`--commit is refused when the repository has ${name}`, (context) => {
        const repository = createRepository(context);
        write(repository.top, file, text);
        assertRefused(repository, "uncommitted-changes", new RegExp(file.replaceAll(".", "\\.")));
    });
}

test("--commit is refused when a tsconfig that another extends has changed, whatever its name", (context) => {
    const repository = createRepository(context);
    write(repository.top, "base.json", "{}\n");
    write(repository.top, "tsconfig.json", JSON.stringify({ extends: "./base.json", include: ["src"] }));
    commitAll(repository.top, "base");
    write(repository.top, "base.json", '{ "compilerOptions": {} }\n');

    assertRefused(repository, "uncommitted-changes", /base\.json/);
});

test("--commit is refused when a source file is deleted", (context) => {
    const repository = createRepository(context);
    write(repository.top, "src/other.ts", "export const one = 1;\n");
    commitAll(repository.top, "other");
    fs.rmSync(path.join(repository.top, "src/other.ts"));

    assertRefused(repository, "uncommitted-changes", /src\/other\.ts/);
});

test("data files and ignored files do not stop --commit", (context) => {
    const { top, workspace } = createRepository(context);
    write(top, ".gitignore", "generated.ts\n");
    commitAll(top, "ignore");
    write(top, "src/generated.ts", "export const one = 1;\n");
    write(top, "data.json", "{}\n");

    const result = renameCountToSum(workspace);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(committedFiles(top), "src/order.ts");
});

test("--commit is refused outside a git repository", (context) => {
    const workspace = temporaryDirectory(context);
    write(workspace, "tsconfig.json", tsconfig);
    write(workspace, "src/order.ts", order);
    // The temporary directory can be in a repository itself.
    setForTest(context, "GIT_CEILING_DIRECTORIES", path.dirname(fs.realpathSync.native(workspace)));

    const result = renameCountToSum(workspace);

    assert.equal(result.exitCode, 1, result.err);
    assert.match(result.err, /refused \(not-a-git-repository\)/);
    assert.equal(read(workspace, "src/order.ts"), order);
});

for (const operation of ["merge", "cherry-pick"]) {
    test(`--commit is refused while a ${operation} is in progress`, (context) => {
        const repository = createRepository(context);
        const { top } = repository;
        git(top, "checkout", "-q", "-b", "side");
        write(top, "notes.txt", "side\n");
        commitAll(top, "side");
        git(top, "checkout", "-q", "main");
        write(top, "notes.txt", "main\n");
        commitAll(top, "main");
        assert.throws(() => git(top, operation, "side"));
        write(top, "notes.txt", "resolved\n");
        git(top, "add", "notes.txt");

        assertRefused(repository, "uncommitted-changes", new RegExp(`A ${operation} is in progress`));
    });
}

test("--commit commits on a detached HEAD, and in a rebase that stopped to edit a commit", (context) => {
    const { top, workspace } = createRepository(context);
    write(top, "notes.txt", "second\n");
    commitAll(top, "second");
    git(top, "-c", "sequence.editor=sed -i.bak s/^pick/edit/", "rebase", "-q", "-i", "HEAD~1");

    const result = renameCountToSum(workspace);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(lastSubject(top), subject);
    assert.equal(status(top), "");
});

test("--commit in a workspace below the root of the repository, with spaces and non-ASCII names", (context) => {
    const below = "a b/räkna";
    const file = "src/blå [1].ts";
    const { top, workspace } = createRepository(context, { below, file });
    write(top, "staged.txt", "x\n");
    git(top, "add", "staged.txt");

    const result = renameCountToSum(workspace, { file });

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(committedFiles(top), `${below}/${file}`);
    assert.equal(status(top), "A  staged.txt\n");
});

test("--commit keeps Windows line endings, also where git converts them", (context) => {
    const text = order.replaceAll("\n", "\r\n");
    const { top, workspace } = createRepository(context, { text });
    // Committed with `\n`, and `\r\n` on disk, as Git for Windows does by default.
    git(top, "config", "core.autocrlf", "true");
    git(top, "add", "--renormalize", ".");
    git(top, "commit", "-q", "-m", "normalize");

    const result = renameCountToSum(workspace);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(read(workspace, "src/order.ts"), text.replaceAll("count", "sum"));
    assert.equal(committedFiles(top), "src/order.ts");
    assert.equal(git(top, "show", "HEAD:src/order.ts"), orderAfterRename);
    assert.equal(status(top), "");
});

test("--commit works in a linked worktree", (context) => {
    const { top } = createRepository(context);
    const worktree = path.join(temporaryDirectory(context), "tree");
    git(top, "worktree", "add", "-q", "-b", "other", worktree);

    const result = renameCountToSum(worktree);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(lastSubject(worktree), subject);
    assert.equal(lastSubject(top), "first");
});

function addSubmodule(context: TestContext, top: string, directory: string) {
    const library = createRepository(context);
    // Git for Windows converts line endings by default, which would not be the files that are committed here.
    const settings = ["-c", "protocol.file.allow=always", "-c", "core.autocrlf=false"];
    git(top, ...settings, "submodule", "add", "-q", library.top, directory);
    configure(path.join(top, directory));
    commitAll(top, "submodule");
}

test("--commit of a workspace in a submodule commits in the submodule", (context) => {
    const { top } = createRepository(context);
    addSubmodule(context, top, "library");

    const result = renameCountToSum(path.join(top, "library"));

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(lastSubject(path.join(top, "library")), subject);
    assert.equal(lastSubject(top), "submodule");
});

test("--commit is refused when the file to edit is in a submodule of the workspace's repository", (context) => {
    const { top } = createRepository(context);
    addSubmodule(context, top, "src/library");
    const file = "src/library/src/order.ts";

    const result = renameCountToSum(top, { file });

    assert.equal(result.exitCode, 1, result.out + result.err);
    assert.match(result.err, /refused \(uncommitted-changes\)/);
    assert.equal(read(top, file), order);
});

function assertCommitFailed(repository: Repository, message: RegExp) {
    const { top, workspace } = repository;
    const head = git(top, "rev-parse", "HEAD");

    const result = renameCountToSum(workspace, { flags: ["--commit", "--json"] });

    assert.equal(result.exitCode, 3, result.err);
    const json = JSON.parse(result.out);
    assert.equal(json.status, "success");
    assert.equal(json.commit.subject, subject);
    const [warning] = json.warnings;
    assert.equal(warning.code, "commit-failed");
    assert.match(warning.message, message);
    assert.equal(read(workspace, "src/order.ts"), orderAfterRename);
    assert.equal(git(top, "rev-parse", "HEAD"), head);
    assert.equal(status(top), "M  src/order.ts\n");
}

test("a hook that rejects the commit leaves the change applied and staged", (context) => {
    const repository = createRepository(context);
    addPreCommitHook(repository, "echo hook says no >&2\nexit 1");
    assertCommitFailed(repository, /hook says no/);
});

test("a hook that prints a lot does not break off the commit", (context) => {
    const repository = createRepository(context);
    addPreCommitHook(repository, "head -c 3000000 /dev/zero | tr '\\0' x");

    const result = renameCountToSum(repository.workspace);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(lastSubject(repository.top), subject);
});

test("a commit that git can't name an author for fails after the change is written", (context) => {
    const repository = createRepository(context);
    // What overrides every configuration, and git does not accept as a name.
    setForTest(context, "GIT_AUTHOR_NAME", "<>");
    assertCommitFailed(repository, /name/);
});

test("what a hook changes without staging it stays out of the commit", (context) => {
    const repository = createRepository(context);
    addPreCommitHook(repository, "echo hooked >> notes.txt");

    const result = renameCountToSum(repository.workspace);

    assert.equal(result.exitCode, 0, result.err);
    assert.equal(committedFiles(repository.top), "src/order.ts");
    assert.equal(status(repository.top), " M notes.txt\n");
});

test("a hook can use pathspec patterns as usual", (context) => {
    const repository = createRepository(context);
    addPreCommitHook(repository, "git ls-files --error-unmatch '*.ts'");

    const result = renameCountToSum(repository.workspace);

    assert.equal(result.exitCode, 0, result.err);
});

test("a text result of a failed commit has the warning, and exit status 3", (context) => {
    const repository = createRepository(context);
    addPreCommitHook(repository, "exit 1");

    const result = renameCountToSum(repository.workspace);

    assert.equal(result.exitCode, 3, result.err);
    assert.match(result.err, /warning \(commit-failed\): The change is applied, but git did not commit it/);
});
