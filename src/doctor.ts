import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import ts from "typescript";
import { checkForNewerVersionNow, type NewerVersionCheck } from "./newerVersion.js";
import type { ToolEnvironment } from "./reportIssue.js";
import { Workspace } from "./workspace.js";

const toolName = "riktig-ts";

export interface DoctorContext {
    tool: ToolEnvironment;
    environment: NodeJS.ProcessEnv;
    homeDirectory: string;
    currentDirectory: string;
    refactorings: readonly string[];
    checkForNewerVersion(): Promise<NewerVersionCheck>;
}

export function currentDoctorContext(tool: ToolEnvironment, refactorings: readonly string[]): DoctorContext {
    return {
        tool,
        environment: process.env,
        homeDirectory: os.homedir(),
        currentDirectory: process.cwd(),
        refactorings,
        checkForNewerVersion: () => checkForNewerVersionNow(toolName, tool.version),
    };
}

type WorkspaceReport =
    | { status: "skipped"; reason: string }
    | { status: "loaded"; tsconfig: string; typescriptVersion: string; fileCount: number }
    | { status: "failed"; tsconfig: string; message: string; refusalCode: null };

type GitReport =
    | { status: "skipped"; reason: string }
    | { status: "git-not-found" }
    | { status: "not-a-repository"; directory: string }
    | { status: "repository"; root: string };

type SkillReport =
    | { status: "skipped"; reason: string }
    | { status: "found"; locations: string[] }
    | { status: "not-found"; searched: string[] };

export interface DoctorReport {
    tool: { name: string } & ToolEnvironment;
    newerVersion: NewerVersionCheck;
    workspace: WorkspaceReport;
    refactorings: { name: string; experimental: boolean }[];
    git: GitReport;
    skill: SkillReport;
}

function gitOutput(directory: string, args: string[]): { found: boolean; output?: string } {
    const result = spawnSync("git", args, { cwd: directory, encoding: "utf8" });
    if (result.error) return { found: false };
    if (result.status !== 0) return { found: true };
    return { found: true, output: result.stdout.trim() };
}

function inspectWorkspace(tsconfigOption: string | undefined, currentDirectory: string): WorkspaceReport {
    if (tsconfigOption === undefined) return { status: "skipped", reason: "no --workspace was given" };
    const tsconfig = path.resolve(currentDirectory, tsconfigOption);
    if (!fs.existsSync(tsconfig)) {
        // The TypeScript tool has no refusal code for a missing tsconfig.json: a refactoring fails with a request error.
        return { status: "failed", tsconfig, message: "The file does not exist.", refusalCode: null };
    }
    try {
        const workspace = Workspace.fromTsconfig(tsconfig);
        return { status: "loaded", tsconfig, typescriptVersion: ts.version, fileCount: workspace.files.size };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { status: "failed", tsconfig, message, refusalCode: null };
    }
}

function inspectGit(tsconfigOption: string | undefined, context: DoctorContext): GitReport {
    if (tsconfigOption === undefined) return { status: "skipped", reason: "no --workspace was given" };
    let directory = path.dirname(path.resolve(context.currentDirectory, tsconfigOption));
    if (!fs.existsSync(directory)) directory = context.currentDirectory;
    const root = gitOutput(directory, ["rev-parse", "--show-toplevel"]);
    if (!root.found) return { status: "git-not-found" };
    if (root.output === undefined) return { status: "not-a-repository", directory };
    return { status: "repository", root: path.resolve(root.output) };
}

function inspectSkill(context: DoctorContext): SkillReport {
    if (context.environment.CLAUDECODE !== "1")
        return { status: "skipped", reason: "this is not running under Claude Code (CLAUDECODE is not 1)" };
    const skillFile = path.join("skills", toolName, "SKILL.md");
    const gitRoot = gitOutput(context.currentDirectory, ["rev-parse", "--show-toplevel"]).output;
    const directories: string[] = [];
    let directory = fs.realpathSync.native(context.currentDirectory);
    const stopAt = gitRoot === undefined ? directory : fs.realpathSync.native(gitRoot);
    for (;;) {
        directories.push(path.join(directory, ".claude"));
        const parent = path.dirname(directory);
        if (directory === stopAt || parent === directory) break;
        directory = parent;
    }
    let userDirectory = path.join(context.homeDirectory, ".claude");
    if (context.environment.CLAUDE_CONFIG_DIR) userDirectory = context.environment.CLAUDE_CONFIG_DIR;
    directories.push(userDirectory);
    const searched = directories.map((claudeDirectory) => path.join(claudeDirectory, skillFile));
    const locations = searched.filter((candidate) => fs.existsSync(candidate));
    if (locations.length > 0) return { status: "found", locations };
    return { status: "not-found", searched };
}

export async function diagnose(tsconfigOption: string | undefined, context: DoctorContext): Promise<DoctorReport> {
    const workspace = inspectWorkspace(tsconfigOption, context.currentDirectory);
    return {
        tool: { name: toolName, ...context.tool },
        newerVersion: await context.checkForNewerVersion(),
        workspace,
        refactorings: context.refactorings.map((name) => ({ name, experimental: false })),
        git: inspectGit(tsconfigOption, context),
        skill: inspectSkill(context),
    };
}

function describeNewerVersion(check: NewerVersionCheck): string[] {
    switch (check.status) {
        case "skipped":
            return [`skipped: ${check.reason}`];
        case "up-to-date":
            return ["none: this is the newest version npm has"];
        case "available":
            return [`${check.version} is available. Update with: npm install --global ${toolName}@${check.tag}`];
        case "error":
            return [`could not check: ${check.message}`];
    }
}

function describeWorkspace(workspace: WorkspaceReport): string[] {
    switch (workspace.status) {
        case "skipped":
            return [`skipped: ${workspace.reason}`];
        case "loaded":
            return [
                `loaded ${workspace.tsconfig}`,
                `with TypeScript ${workspace.typescriptVersion}, ${workspace.fileCount} source files`,
            ];
        case "failed":
            return [
                `failed to load ${workspace.tsconfig}: ${workspace.message}`,
                "A refactoring would not run: this tool has no refusal code for it, and fails with exit code 2.",
            ];
    }
}

function describeGit(git: GitReport): string[] {
    switch (git.status) {
        case "skipped":
            return [`skipped: ${git.reason}`];
        case "git-not-found":
            return ["git is not on the path; --commit needs it"];
        case "not-a-repository":
            return [`git is available, but ${git.directory} is not in a git repository; --commit needs one`];
        case "repository":
            return [`git is available, and the workspace is in the repository at ${git.root}`];
    }
}

function describeSkill(skill: SkillReport): string[] {
    switch (skill.status) {
        case "skipped":
            return [`skipped: ${skill.reason}`];
        case "found":
            return skill.locations.map((location) => `found ${location}`);
        case "not-found":
            return [
                ...skill.searched.map((location) => `not found: ${location}`),
                "Claude Code may still have the skill from a place doctor cannot see, such as a plugin.",
                `If not, run: ${toolName} install`,
            ];
    }
}

export function formatReport(report: DoctorReport): string {
    const section = (title: string, lines: string[]) => [title, ...lines.map((line) => `  ${line}`), ""];
    return [
        ...section("Tool", [
            `${report.tool.name} ${report.tool.version}`,
            report.tool.operatingSystem,
            report.tool.runtime,
        ]),
        ...section("Newer version", describeNewerVersion(report.newerVersion)),
        ...section("Workspace", describeWorkspace(report.workspace)),
        ...section(
            "Refactorings",
            report.refactorings.map((r) => (r.experimental ? `${r.name} (experimental)` : r.name)),
        ),
        ...section("Git", describeGit(report.git)),
        ...section("Skill", describeSkill(report.skill)),
    ].join("\n");
}

/** Runs `doctor`; `args` are the arguments after the command name. Returns the exit code. */
export async function doctorCommand(
    args: readonly string[],
    output: { out(text: string): void; err(text: string): void },
    context: DoctorContext,
): Promise<number> {
    let values;
    try {
        values = parseArgs({
            args: [...args],
            options: { workspace: { type: "string" }, json: { type: "boolean", default: false } },
        }).values;
    } catch (error) {
        output.err(
            `${error instanceof Error ? error.message : String(error)}\nUsage: ${toolName} doctor [--workspace tsconfig.json] [--json]\n`,
        );
        return 2;
    }
    const report = await diagnose(values.workspace, context);
    if (values.json) output.out(JSON.stringify(report, undefined, 2) + "\n");
    else output.out(formatReport(report));
    return report.workspace.status === "failed" ? 2 : 0;
}
