/** `--commit`: commits only the files that a refactoring edits (the specification's commit-message-generation.md). */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import ts from "typescript";
import type { RefusalCode, RefusedResult } from "./protocol.js";
import { refuse } from "./results.js";
import { toForwardSlashes, type Workspace } from "./workspace.js";

/**
 * Why the change must not be applied and committed, or undefined. Then the edited files are tracked and have no changes,
 * and neither has any other file of the repository that the check of the change may have read.
 */
export function refusalBeforeApplying(workspace: Workspace, editedFiles: readonly string[]): RefusedResult | undefined {
    const location = git(workspace.root, ["rev-parse", "--is-inside-work-tree", "--show-cdup", "--show-prefix"]);
    const [isInsideWorkTree, pathToTop, prefix] = location.output.split("\n");
    if (!location.succeeded || isInsideWorkTree !== "true") {
        const why = location.succeeded ? "" : ` git says: ${location.output.trim()}`;
        return refusal("not-a-git-repository", `${workspace.root} is not in a git work tree.${why}`);
    }
    const top = path.resolve(fs.realpathSync.native(workspace.root), pathToTop);
    const status = git(top, [
        "status",
        "--porcelain",
        "-z",
        "--no-renames",
        "--untracked-files=all",
        "--ignore-submodules=none",
    ]);
    const index = git(top, ["ls-files", "-v", "-z"]);
    // Without these, nothing shows that the files are committed.
    for (const command of [status, index])
        if (!command.succeeded) return refusal("uncommitted-changes", `git failed: ${command.output.trim()}`);

    for (const [head, operation] of [
        ["MERGE_HEAD", "merge"],
        ["CHERRY_PICK_HEAD", "cherry-pick"],
    ]) {
        if (git(top, ["rev-parse", "--quiet", "--verify", head]).succeeded)
            return refusal(
                "uncommitted-changes",
                `A ${operation} is in progress, so git can't commit only some files.`,
            );
    }

    const changes = entriesOf(status.output).map((entry) => ({ state: entry.slice(0, 2), file: entry.slice(3) }));
    const unmerged = changes.filter(({ state }) => state.includes("U") || state === "AA" || state === "DD");
    if (unmerged.length > 0) return uncommitted("Files have merge conflicts", unmerged.map(describe));

    // `H` is a file that git compares with the disk; other tags hide changes, and an untracked file has none.
    const tagOfFile = new Map(entriesOf(index.output).map((entry) => [entry.slice(2), entry[0]]));
    const edited = editedFiles.map((file) => path.posix.join(prefix, file));
    const notCommitted = edited.flatMap((file) => {
        const change = changes.find((candidate) => candidate.file === file);
        if (change) return [describe(change)];
        if (tagOfFile.get(file) === "H") return [];
        return [`${file} (not tracked here, or git is told to overlook its changes)`];
    });
    if (notCommitted.length > 0)
        return uncommitted("A file that the refactoring would edit is not committed as it is on disk", notCommitted);

    const isReadForTheChange = fileTellerOf(workspace, top);
    const hidden = [...tagOfFile]
        .filter(([file, tag]) => tag !== "H" && fs.existsSync(path.join(top, file)))
        .map(([file]) => ({ state: "(overlooked by git)", file }));
    const others = [...changes, ...hidden].filter(isReadForTheChange);
    if (others.length > 0) {
        return uncommitted(
            "Other files that the workspace is built from are not committed, and the check of the change relied on them",
            others.map(describe),
        );
    }
    return undefined;

    function refusal(code: RefusalCode, message: string, suggestion?: string) {
        return refuse(workspace, code, message, undefined, suggestion);
    }

    function uncommitted(what: string, files: readonly string[]) {
        const message = `${what}:\n${files.join("\n")}`;
        return refusal("uncommitted-changes", message, "Commit or stash those changes first.");
    }
}

/**
 * Commits the files, which are relative to the workspace, and nothing else; never amends, pushes or skips hooks.
 * Returns what git said when it did not commit.
 */
export function commitFiles(workspaceRoot: string, files: readonly string[], message: string): string | undefined {
    // Without paths, git would commit whatever is staged.
    if (files.length === 0) return undefined;
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-"));
    try {
        // In files, because a command line has a limited length.
        const messageFile = path.join(directory, "message");
        const pathsFile = path.join(directory, "paths");
        fs.writeFileSync(messageFile, message);
        // Each file as it is named: `[id].ts` is not a pattern. The environment would tell that to hooks too.
        fs.writeFileSync(pathsFile, files.map((file) => `:(literal)${file}`).join("\0"));
        const paths = [`--pathspec-from-file=${pathsFile}`, "--pathspec-file-nul"];
        for (const command of [
            ["add", "--update", ...paths],
            ["commit", `--file=${messageFile}`, ...paths],
        ]) {
            const done = git(workspaceRoot, command);
            if (!done.succeeded) return done.output.trim();
        }
        return undefined;
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
}

function git(directory: string, args: readonly string[]): { succeeded: boolean; output: string } {
    const done = spawnSync("git", args, {
        cwd: directory,
        encoding: "utf8",
        input: "",
        // A hook may print any amount, and running out of room would stop git half way.
        maxBuffer: Infinity,
    });
    if (done.error) return { succeeded: false, output: done.error.message };
    if (done.status === 0) return { succeeded: true, output: done.stdout };
    return { succeeded: false, output: done.stdout + done.stderr };
}

function entriesOf(nulSeparated: string): string[] {
    return nulSeparated.split("\0").filter((entry) => entry !== "");
}

function describe({ state, file }: { state: string; file: string }) {
    return `${state} ${file}`;
}

/** Tells whether a changed file of the repository may be one that the tool or a build of the workspace reads. */
function fileTellerOf(workspace: Workspace, top: string) {
    const realPath = (fileName: string) => {
        if (!fs.existsSync(fileName)) return toForwardSlashes(fileName);
        return toForwardSlashes(fs.realpathSync.native(fileName));
    };
    const loaded = new Set([...workspace.files.keys()].map(realPath));
    let extended: Set<string> | undefined;

    return ({ state, file }: { state: string; file: string }) => {
        const onDisk = realPath(path.join(top, file));
        const isDirectory = fs.existsSync(onDisk) && fs.statSync(onDisk).isDirectory();
        // A submodule, another repository, or a link to a directory.
        if (isDirectory) return [...loaded].some((name) => name.startsWith(`${onDisk.replace(/\/$/, "")}/`));
        if (loaded.has(onDisk) || /\.[cm]?[jt]sx?$/.test(file)) return true;
        if (!file.endsWith(".json")) return false;
        if (state.includes("D") || /(^|\/)(package|[jt]sconfig\b[^/]*)\.json$/.test(file)) return true;
        extended ??= new Set(extendedConfigurations(workspace, top).map(realPath));
        return extended.has(onDisk);
    };
}

/** The files that the tsconfig files of the repository extend, directly or not. */
function extendedConfigurations(workspace: Workspace, top: string): string[] {
    const listed = git(top, ["ls-files", "-z"]).output;
    const tsconfigs = entriesOf(listed)
        .filter((file) => /(^|\/)[jt]sconfig\b[^/]*\.json$/.test(file))
        .map((file) => path.join(top, file));
    if (workspace.tsconfig) tsconfigs.push(workspace.tsconfig);
    return tsconfigs.flatMap((tsconfig) => {
        if (!fs.existsSync(tsconfig)) return [];
        const source = ts.readJsonConfigFile(tsconfig, ts.sys.readFile);
        ts.parseJsonSourceFileConfigFileContent(source, ts.sys, path.dirname(tsconfig), undefined, tsconfig);
        return source.extendedSourceFiles ?? [];
    });
}
