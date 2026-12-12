import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { verify } from "approvals";
import { doctorCommand, type DoctorContext } from "../src/doctor.js";
import type { NewerVersionCheck } from "../src/newerVersion.js";

const testsDirectory = path.join(__dirname, "..", "..", "tests", "doctor-approvals");

function temporaryDirectory(): string {
    return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-doctor-")));
}

function createProject(directory: string): string {
    fs.mkdirSync(path.join(directory, "src"), { recursive: true });
    fs.writeFileSync(
        path.join(directory, "tsconfig.json"),
        JSON.stringify({ compilerOptions: { strict: true, target: "es2023", module: "nodenext" }, include: ["src"] }),
    );
    fs.writeFileSync(path.join(directory, "src", "order.ts"), "export const price = 2;\n");
    return path.join(directory, "tsconfig.json");
}

function initializeGitRepository(directory: string) {
    execFileSync("git", ["init", "--quiet"], { cwd: directory });
}

function writeSkill(claudeDirectory: string) {
    const skillFile = path.join(claudeDirectory, "skills", "riktig-ts", "SKILL.md");
    fs.mkdirSync(path.dirname(skillFile), { recursive: true });
    fs.writeFileSync(skillFile, "---\nname: riktig-ts\n---\n");
}

interface Scenario {
    currentDirectory: string;
    homeDirectory: string;
    environment?: NodeJS.ProcessEnv;
    newerVersion?: NewerVersionCheck;
}

async function runDoctor(args: string[], scenario: Scenario) {
    const context: DoctorContext = {
        tool: { version: "1.2.3", operatingSystem: "TestOS 1.0", runtime: "Node.js 22.0.0" },
        environment: scenario.environment ?? {},
        homeDirectory: scenario.homeDirectory,
        currentDirectory: scenario.currentDirectory,
        refactorings: ["rename", "extract-iife"],
        checkForNewerVersion: () => Promise.resolve(scenario.newerVersion ?? { status: "up-to-date" }),
    };
    let out = "";
    let err = "";
    const exitCode = await doctorCommand(args, { out: (text) => (out += text), err: (text) => (err += text) }, context);
    return { exitCode, out, err };
}

/** Replaces the temporary directories with names that are the same on every machine. */
function stable(text: string, directories: Record<string, string>): string {
    let result = text.replaceAll("\r\n", "\n");
    for (const [name, directory] of Object.entries(directories)) {
        result = result.replaceAll(directory, `<${name}>`).replaceAll(directory.replaceAll("\\", "/"), `<${name}>`);
    }
    return result.replaceAll("\\", "/");
}

function approve(name: string, text: string) {
    verify(testsDirectory, name, text, { reporters: ["nodediff"] });
}

test("with no workspace it skips the workspace and git checks", async () => {
    const empty = temporaryDirectory();
    const result = await runDoctor([], { currentDirectory: empty, homeDirectory: empty });
    assert.equal(result.exitCode, 0, result.err);
    approve("no-workspace", stable(result.out, { empty }));
});

test("with a good workspace in a git repository it reports what it loaded", async () => {
    const project = temporaryDirectory();
    initializeGitRepository(project);
    const tsconfig = createProject(project);
    const result = await runDoctor(["--workspace", tsconfig], { currentDirectory: project, homeDirectory: project });
    assert.equal(result.exitCode, 0, result.err);
    const typescriptVersion = (
        JSON.parse(
            fs.readFileSync(path.join(__dirname, "..", "..", "node_modules", "typescript", "package.json"), "utf8"),
        ) as { version: string }
    ).version;
    approve("good-workspace", stable(result.out, { project }).replaceAll(typescriptVersion, "<typescript>"));
});

test("a workspace that is not in a git repository is reported without failing", async () => {
    const project = temporaryDirectory();
    const tsconfig = createProject(project);
    const result = await runDoctor(["--workspace", tsconfig], { currentDirectory: project, homeDirectory: project });
    assert.equal(result.exitCode, 0, result.err);
    assert.match(result.out, /Git\n {2}git is available, but .* is not in a git repository/);
});

test("a missing tsconfig.json fails with exit code 2 and says what a refactoring would get", async () => {
    const empty = temporaryDirectory();
    const result = await runDoctor(["--workspace", "tsconfig.json"], { currentDirectory: empty, homeDirectory: empty });
    assert.equal(result.exitCode, 2);
    approve("missing-tsconfig", stable(result.out, { empty }));
});

test("a tsconfig.json that does not parse fails with exit code 2", async () => {
    const project = temporaryDirectory();
    fs.writeFileSync(path.join(project, "tsconfig.json"), "{ not json");
    const result = await runDoctor(["--workspace", "tsconfig.json"], {
        currentDirectory: project,
        homeDirectory: project,
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.out, /failed to load/);
});

test("a newer version, a registry error and a skipped check do not change the exit code", async () => {
    const empty = temporaryDirectory();
    const newerVersions: NewerVersionCheck[] = [
        { status: "available", tag: "latest", version: "9.9.9" },
        { status: "error", message: "getaddrinfo ENOTFOUND registry.npmjs.org" },
        { status: "skipped", reason: "CI is set" },
    ];
    for (const newerVersion of newerVersions) {
        const result = await runDoctor([], { currentDirectory: empty, homeDirectory: empty, newerVersion });
        assert.equal(result.exitCode, 0);
        approve(`newer-version-${newerVersion.status}`, stable(result.out, { empty }).split("Workspace")[0]);
    }
});

test("outside Claude Code the skill check is skipped", async () => {
    const empty = temporaryDirectory();
    const result = await runDoctor([], {
        currentDirectory: empty,
        homeDirectory: empty,
        environment: { CLAUDECODE: "0" },
    });
    assert.match(result.out, /Skill\n {2}skipped: this is not running under Claude Code/);
});

test("under Claude Code it reports a skill in the repository and one in the user's directory", async () => {
    const repository = temporaryDirectory();
    initializeGitRepository(repository);
    const subdirectory = path.join(repository, "packages", "app");
    fs.mkdirSync(subdirectory, { recursive: true });
    const home = temporaryDirectory();
    writeSkill(path.join(repository, ".claude"));
    writeSkill(path.join(home, ".claude"));
    const result = await runDoctor([], {
        currentDirectory: subdirectory,
        homeDirectory: home,
        environment: { CLAUDECODE: "1" },
    });
    approve("skill-found", stable(result.out, { repository, home }).split("Skill")[1]);
});

test("CLAUDE_CONFIG_DIR replaces ~/.claude", async () => {
    const repository = temporaryDirectory();
    initializeGitRepository(repository);
    const home = temporaryDirectory();
    const configuration = temporaryDirectory();
    writeSkill(path.join(home, ".claude"));
    writeSkill(configuration);
    const result = await runDoctor([], {
        currentDirectory: repository,
        homeDirectory: home,
        environment: { CLAUDECODE: "1", CLAUDE_CONFIG_DIR: configuration },
    });
    const report = JSON.parse(
        (
            await runDoctor(["--json"], {
                currentDirectory: repository,
                homeDirectory: home,
                environment: { CLAUDECODE: "1", CLAUDE_CONFIG_DIR: configuration },
            })
        ).out,
    );
    assert.deepEqual(report.skill.locations, [path.join(configuration, "skills", "riktig-ts", "SKILL.md")]);
    assert.match(result.out, /found /);
});

test("under Claude Code with no skill it suggests install", async () => {
    const repository = temporaryDirectory();
    initializeGitRepository(repository);
    const home = temporaryDirectory();
    const result = await runDoctor([], {
        currentDirectory: repository,
        homeDirectory: home,
        environment: { CLAUDECODE: "1" },
    });
    assert.equal(result.exitCode, 0);
    approve("skill-not-found", stable(result.out, { repository, home }).split("Skill")[1]);
});

test("--json emits the same report as JSON", async () => {
    const project = temporaryDirectory();
    initializeGitRepository(project);
    const tsconfig = createProject(project);
    const result = await runDoctor(["--workspace", tsconfig, "--json"], {
        currentDirectory: project,
        homeDirectory: project,
    });
    assert.equal(result.exitCode, 0, result.err);
    const report = JSON.parse(result.out);
    assert.deepEqual(report.tool, {
        name: "riktig-ts",
        version: "1.2.3",
        operatingSystem: "TestOS 1.0",
        runtime: "Node.js 22.0.0",
    });
    assert.equal(report.workspace.status, "loaded");
    assert.equal(report.git.status, "repository");
    assert.deepEqual(report.refactorings, [
        { name: "rename", experimental: false },
        { name: "extract-iife", experimental: false },
    ]);
});

test("the command line runs doctor and sets the exit code", async () => {
    const { spawnSync } = await import("node:child_process");
    const project = temporaryDirectory();
    const tsconfig = createProject(project);
    const cli = path.join(__dirname, "..", "src", "cli.js");
    const run = (workspace: string) =>
        spawnSync(process.execPath, [cli, "doctor", "--workspace", workspace, "--json"], {
            cwd: project,
            encoding: "utf8",
            env: { ...process.env, CI: "1", CLAUDECODE: "0" },
        });
    const good = run(tsconfig);
    assert.equal(good.status, 0, good.stderr);
    assert.equal(JSON.parse(good.stdout).newerVersion.status, "skipped");
    assert.equal(run("missing.json").status, 2);
});

test("an unknown option exits with 2", async () => {
    const empty = temporaryDirectory();
    const result = await runDoctor(["--bogus"], { currentDirectory: empty, homeDirectory: empty });
    assert.equal(result.exitCode, 2);
    assert.match(result.err, /Usage: riktig-ts doctor/);
});
