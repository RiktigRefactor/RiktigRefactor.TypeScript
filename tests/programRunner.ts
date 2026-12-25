import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import ts from "typescript";
import { describeDiagnostic, allDiagnostics } from "../src/verification.js";
import { Workspace } from "../src/workspace.js";

export interface ProgramOutcome {
    passed: boolean;
    failure?: string;
}

/** A program on disk, for a case that needs its own tsconfig, packages, links, or files that the tsconfig doesn't list. */
export interface ProgramOnDisk {
    /** Relative to the directory of the case's input. */
    files: ReadonlyMap<string, string>;
    /** Symbolic links to make: from the path of the link to the directory it leads to. */
    links?: Record<string, string>;
    /** The tsconfig, relative to the input. */
    workspace?: string;
    /** Other tsconfigs to compile as well. */
    otherProjects?: string[];
    /** The file that Node.js runs after the compiler wrote its output. */
    run?: string;
    nodeArguments?: string[];
    /** For a program that has compile errors, which some cases are about. */
    hasErrors?: boolean;
}

/** Writes the program to a new directory, which the caller deletes. */
export function writeProgram({ files, links }: ProgramOnDisk): string {
    const directory = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-case-")));
    for (const [file, text] of files) {
        fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
        fs.writeFileSync(path.join(directory, file), text);
    }
    for (const [link, target] of Object.entries(links ?? {})) {
        fs.mkdirSync(path.dirname(path.join(directory, link)), { recursive: true });
        // A junction, unlike a symbolic link, needs no special rights on Windows.
        fs.symlinkSync(path.join(directory, target), path.join(directory, link), "junction");
    }
    return directory;
}

/** Type-checks the program, emits it as its tsconfig says, and runs it with Node; it throws if its behavior is wrong. */
export function compileAndRunOnDisk(program: ProgramOnDisk): ProgramOutcome {
    const directory = writeProgram(program);
    try {
        for (const name of [program.workspace ?? "tsconfig.json", ...(program.otherProjects ?? [])]) {
            const tsconfig = path.join(directory, name);
            const { config } = ts.readConfigFile(tsconfig, ts.sys.readFile);
            const parsed = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(tsconfig));
            const compiled = ts.createProgram(parsed.fileNames, parsed.options);
            const diagnostics = allDiagnostics(compiled);
            if (diagnostics.length > 0 && !program.hasErrors)
                return { passed: false, failure: diagnostics.map(describeDiagnostic).join("\n") };
            compiled.emit();
        }
        const nodeArguments = ["--no-warnings", ...(program.nodeArguments ?? []), program.run ?? "dist/main.js"];
        const run = spawnSync(process.execPath, nodeArguments, { cwd: directory, encoding: "utf8", timeout: 20000 });
        if (run.status !== 0) return { passed: false, failure: `exit ${run.status}: ${run.stderr}${run.stdout}` };
        return { passed: true };
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
}

/** Type-checks the workspace, emits it, and runs `main.ts` with Node; the program throws if its behavior is wrong. */
export function compileAndRun(workspace: Workspace): ProgramOutcome {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-"));
    try {
        const emitting = new Workspace(workspace.root, workspace.files, {
            ...workspace.compilerOptions,
            noEmit: false,
            outDir,
            rootDir: workspace.root,
        });
        const program = emitting.createLanguageService().getProgram()!;
        const diagnostics = allDiagnostics(program);
        if (diagnostics.length > 0) return { passed: false, failure: diagnostics.map(describeDiagnostic).join("\n") };
        program.emit(undefined, (fileName, text) => {
            fs.mkdirSync(path.dirname(fileName), { recursive: true });
            fs.writeFileSync(fileName, text);
        });
        const run = spawnSync(process.execPath, [path.join(outDir, "main.js")], { encoding: "utf8", timeout: 20000 });
        if (run.status !== 0) return { passed: false, failure: `exit ${run.status}: ${run.stderr}${run.stdout}` };
        return { passed: true };
    } finally {
        fs.rmSync(outDir, { recursive: true, force: true });
    }
}
