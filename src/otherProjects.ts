import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import { offsetOf } from "./edits.js";
import { exportedNamesOf } from "./exportedNames.js";
import type { Edit, Position, RefusalCode, Result } from "./protocol.js";
import { refuse } from "./results.js";
import { identifierAt } from "./syntax.js";
import { RequestError, toForwardSlashes, Workspace } from "./workspace.js";

/** More projects, or a project with more files, take too long to load, so then the text of the files decides. */
export interface ReadingLimits {
    projects: number;
    filesOfProject: number;
}

const defaultLimits: ReadingLimits = { projects: 20, filesOfProject: 10_000 };

/** A place that a request acts on, relative to the root of the workspace. */
interface Cursor {
    file: string;
    position: Position;
}

/**
 * Makes the same change in the other projects of the repository that have the changed declaration, such as tests with a
 * tsconfig of their own, when the result says that code elsewhere could be using it. The result has the edits of all.
 * It is refused when another project refuses, or when a project might use the declaration but can't be followed.
 */
export function changeOtherProjects(
    workspace: Workspace,
    result: Result,
    run: (other: Workspace, declaration: Cursor) => Result,
    limits = defaultLimits,
): Result {
    if (result.status !== "success" || !workspace.tsconfig) return result;
    const declarations = result.warnings
        .filter(({ code }) => code === "visible-outside-workspace")
        .map(({ location }) => location!);
    if (declarations.length === 0) return result;
    const changedFiles = new Set([...result.edits, ...declarations].map(({ file }) => workspace.absolutePath(file)));
    const names = namesIn(workspace, declarations);
    const repository = repositoryOf(workspace.root);
    const known = new Set(workspace.files.keys());
    const merged = new MergedEdits(workspace, result.edits);
    let warnings = result.warnings;
    let loadedProjects = 0;

    const { projects, outputs, unlistedScripts } = projectsIn(repository, workspace.tsconfig);
    const scripts = unlistedScripts.filter((fileName) => !known.has(fileName));
    const script = findMention(
        scripts.filter((fileName) => loadsChanged(fileName, changedFiles, repository, outputs)),
        names,
        changedFiles,
    );
    if (script) {
        return refuse(
            workspace,
            "import-not-resolved",
            `${workspace.relativePath(script)} is JavaScript that no tsconfig lists. It loads code of the repository and mentions what the change is about, so its uses could be missed.`,
        );
    }
    for (const project of projects) {
        const outside = project.fileNames.filter((fileName) => !known.has(fileName));
        if (outside.length === 0) continue;
        const reach = follow(project, changedFiles, repository, outputs, limits.filesOfProject);
        const unfollowed = findMention(
            reach.unfollowed.filter((fileName) => !known.has(fileName)),
            names,
            changedFiles,
        );
        if (unfollowed) return cannotFollow(unfollowed, project, "loads code in a way that the tool can't follow");
        project.fileNames.forEach((fileName) => known.add(fileName));
        const isTooLarge = reach.files.size > limits.filesOfProject;
        if (!reach.isChanged && !isTooLarge) continue;
        loadedProjects++;
        if (loadedProjects > limits.projects || isTooLarge) {
            const unread = findMention(outside, names, changedFiles);
            if (unread) return cannotFollow(unread, project, "belongs to more projects than the tool reads");
            continue;
        }
        const other = workspace.loadOtherProject(project.tsconfig, repository);
        const inOther = declarations.find(({ file }) => other.files.has(workspace.absolutePath(file)));
        // The project has only code that the change edits, and not what it declares.
        if (!inOther) continue;
        let changed: Result;
        try {
            changed = run(other, { file: inOther.file, position: inOther.start });
        } catch (error) {
            if (!(error instanceof RequestError)) throw error;
            changed = refuse(other, "not-renameable", error.message);
        }
        const name = workspace.relativePath(project.tsconfig);
        if (changed.status === "refused") {
            const reasons = changed.reasons.map((reason) => ({
                ...reason,
                message: `${reason.message} This is in another project of the repository, ${name}.`,
            }));
            return { ...changed, reasons };
        }
        const conflict = merged.add(other, changed.edits);
        if (conflict) {
            return refuse(
                workspace,
                "not-renameable",
                `${conflict} is also in another project of the repository, ${name}, where the change would be another one.`,
            );
        }
        const isNew = (warning: object) => !warnings.some((known) => JSON.stringify(known) === JSON.stringify(warning));
        warnings = [...warnings, ...changed.warnings.filter(isNew)];
    }
    const { edits } = merged;
    return { ...result, edits, warnings, commit: { ...result.commit, body: bodyFor(edits, result.commit.body) } };

    function cannotFollow(fileName: string, project: Project, why: string): Result {
        const code: RefusalCode = "import-not-resolved";
        const file = workspace.relativePath(fileName);
        return refuse(
            workspace,
            code,
            `${file}, in another project of the repository (${workspace.relativePath(project.tsconfig)}), ${why}, and mentions what the change is about, so its uses could be missed.`,
        );
    }
}

/** The body of a commit message says how much was changed. */
function bodyFor(edits: readonly Edit[], body: string): string {
    const files = new Set(edits.map(({ file }) => file)).size;
    const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
    return body.replace(
        / across \d+ files? \(\d+ references?\)/,
        ` across ${plural(files, "file")} (${plural(edits.length, "reference")})`,
    );
}

/** The edits of several projects; a file that two of them have must get the same edits from both. */
class MergedEdits {
    private readonly workspace: Workspace;
    private readonly editsOf = new Map<string, Edit[]>();
    private readonly read: Set<string>;

    constructor(workspace: Workspace, edits: readonly Edit[]) {
        this.workspace = workspace;
        this.read = new Set(workspace.files.keys());
        for (const [file, own] of byFile(edits)) this.editsOf.set(file, own);
    }

    get edits(): Edit[] {
        return [...this.editsOf.values()].flat();
    }

    /** Returns a file that would get other edits than from the projects before, or undefined. */
    add(other: Workspace, edits: readonly Edit[]): string | undefined {
        const added = byFile(edits);
        for (const fileName of other.files.keys()) {
            if (!this.read.has(fileName)) continue;
            const file = this.workspace.relativePath(fileName);
            if (!areSame(added.get(file) ?? [], this.editsOf.get(file) ?? [])) return file;
        }
        for (const [file, own] of added) this.editsOf.set(file, own);
        for (const [fileName, text] of other.files) {
            this.read.add(fileName);
            this.workspace.addFileOfAnotherProject(fileName, text);
        }
        return undefined;
    }
}

function byFile(edits: readonly Edit[]): Map<string, Edit[]> {
    const result = new Map<string, Edit[]>();
    for (const edit of edits) result.set(edit.file, [...(result.get(edit.file) ?? []), edit]);
    return result;
}

function areSame(edits: readonly Edit[], others: readonly Edit[]): boolean {
    const keys = (list: readonly Edit[]) =>
        list
            .map(({ start, end, newText }) => JSON.stringify([start.line, start.column, end.line, end.column, newText]))
            .sort()
            .join("\n");
    return keys(edits) === keys(others);
}

/** The names of the declarations, and those that modules export them as. */
function namesIn(workspace: Workspace, declarations: readonly { file: string; start: Position }[]): Set<string> {
    const names = new Set<string>();
    const program = workspace.createLanguageService().getProgram()!;
    for (const { file, start } of declarations) {
        const fileName = workspace.absolutePath(file);
        const name = identifierAt(program.getSourceFile(fileName)!, offsetOf(workspace.files.get(fileName)!, start)!);
        if (!name) continue;
        names.add(name.text);
        for (const exported of exportedNamesOf(program, workspace, name.parent as ts.NamedDeclaration).names)
            names.add(exported);
    }
    return names;
}

/** The first of the files whose text has one of the names or names a changed module. */
function findMention(
    files: readonly string[],
    names: ReadonlySet<string>,
    changedFiles: ReadonlySet<string>,
): string | undefined {
    const modules = [...changedFiles].map((fileName) =>
        path.posix.basename(fileName).replace(/(\.d)?\.[cm]?[jt]sx?$/, ""),
    );
    const words = new Set([...names, ...modules.filter((module) => module !== "index")]);
    for (const fileName of files) {
        const text = ts.sys.readFile(fileName) ?? "";
        if ([...words].some((word) => new RegExp(`(?<![\\w$])${word.replace(/\W/g, "\\$&")}(?![\\w$])`).test(text)))
            return fileName;
    }
    return undefined;
}

interface Project {
    tsconfig: string;
    fileNames: string[];
    options: ts.CompilerOptions;
}

/** The directory of the Git repository, or else of the outermost package that the directory is in. */
function repositoryOf(directory: string): string {
    let outermostPackage = directory;
    for (let current = directory; ; current = toForwardSlashes(path.dirname(current))) {
        if (fs.existsSync(path.posix.join(current, ".git"))) return current;
        if (fs.existsSync(path.posix.join(current, "package.json"))) outermostPackage = current;
        if (toForwardSlashes(path.dirname(current)) === current) return outermostPackage;
    }
}

/** The projects of the repository but the given one. One that others extend comes last: it can list files of all. */
function projectsIn(
    repository: string,
    except: string,
): { projects: Project[]; outputs: string[]; unlistedScripts: string[] } {
    const tsconfigs: string[] = [];
    const scripts: string[] = [];
    const visit = (directory: string) => {
        const entries = fs.readdirSync(directory, { withFileTypes: true });
        // A submodule or another working tree is another repository.
        if (directory !== repository && entries.some((entry) => entry.name === ".git")) return;
        for (const entry of entries) {
            const name = path.posix.join(directory, entry.name);
            if (entry.isDirectory() && entry.name !== "node_modules" && entry.name !== ".git") visit(name);
            else if (entry.isFile() && /^[jt]sconfig\b.*\.json$/.test(entry.name)) tsconfigs.push(name);
            else if (entry.isFile() && /\.[cm]?jsx?$/.test(entry.name)) scripts.push(name);
        }
    };
    visit(repository);
    const extended = new Set<string>();
    const projects = tsconfigs.map((tsconfig) => {
        const extendedByThis: string[] = [];
        const project = readProject(tsconfig, extendedByThis);
        extendedByThis.forEach((name) => extended.add(name));
        return project;
    });
    const outputs = projects
        .flatMap(({ options }) => [options.outDir, options.declarationDir])
        .filter((output) => output !== undefined)
        .map((output) => toForwardSlashes(path.resolve(output)));
    const isExtended = ({ tsconfig }: Project) => Number(extended.has(tsconfig));
    const others = projects.filter(({ tsconfig }) => tsconfig !== except && !isOutput(tsconfig, outputs));
    const listed = new Set(projects.flatMap(({ fileNames }) => fileNames));
    const unlistedScripts = scripts.filter((fileName) => !listed.has(fileName) && !isOutput(fileName, outputs));
    return { projects: others.sort((a, b) => isExtended(a) - isExtended(b)), outputs, unlistedScripts };
}

function isOutput(fileName: string, outputs: readonly string[]): boolean {
    return outputs.some((output) => fileName.startsWith(`${output}/`));
}

/** A tsconfig that can't be read counts as one that lists every file in its directory. */
function readProject(tsconfig: string, extended: string[]): Project {
    const { config } = ts.readConfigFile(tsconfig, ts.sys.readFile);
    const directory = path.posix.dirname(tsconfig);
    const parsed = ts.parseJsonConfigFileContent(config ?? {}, ts.sys, directory, undefined, tsconfig);
    for (const base of [(config as { extends?: string | string[] } | undefined)?.extends ?? []].flat()) {
        if (typeof base !== "string" || !base.startsWith(".")) continue;
        const name = path.posix.join(directory, base);
        extended.push(name, `${name}.json`);
    }
    return {
        tsconfig,
        fileNames: parsed.fileNames.map((fileName) => toForwardSlashes(path.resolve(fileName))),
        options: parsed.options,
    };
}

/** True when the script loads a changed file, what a build may have written for it, or its package. */
function loadsChanged(
    script: string,
    changedFiles: ReadonlySet<string>,
    repository: string,
    outputs: readonly string[],
): boolean {
    const options = {
        allowJs: true,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
    };
    const reach = follow(
        { tsconfig: script, fileNames: [script], options },
        changedFiles,
        repository,
        outputs,
        defaultLimits.filesOfProject,
    );
    return reach.isChanged || reach.unfollowed.length > 0;
}

/** Whether an import looks for an ES module depends on more than its file, so each way counts. */
const modes: readonly ts.ResolutionMode[] = [undefined, ts.ModuleKind.ESNext, ts.ModuleKind.CommonJS];

/** `path.posix.resolve` would take a path that starts with a drive letter for a relative one. */
function fromDirectoryOf(fileName: string, relative: string): string {
    return path.isAbsolute(relative) ? relative : path.posix.join(path.posix.dirname(fileName), relative);
}

/** Follows the imports of the project without type-checking it. */
function follow(
    { fileNames, options }: Project,
    changedFiles: ReadonlySet<string>,
    repository: string,
    outputs: readonly string[],
    mostFiles: number,
) {
    const files = new Set(fileNames);
    /** Files with an import that leads to a build's output, or nowhere although it is of the repository's own code. */
    const unfollowed: string[] = [];
    const packages = packageNamesAround(changedFiles, repository);
    const cache = ts.createModuleResolutionCache(repository, (name) => name, options);
    for (const fileName of files) {
        if (files.size > mostFiles) break;
        const { importedFiles, referencedFiles } = ts.preProcessFile(ts.sys.readFile(fileName) ?? "", true, true);
        for (const { fileName: referenced } of referencedFiles) files.add(fromDirectoryOf(fileName, referenced));
        for (const { fileName: specifier } of importedFiles) {
            const resolved = modes
                .map((mode) => ts.resolveModuleName(specifier, fileName, options, ts.sys, cache, undefined, mode))
                .find(({ resolvedModule }) => resolvedModule)?.resolvedModule?.resolvedFileName;
            const isOfChangedPackage =
                specifier.startsWith("#") || packages.some((name) => `${specifier}/`.startsWith(`${name}/`));
            const isRelative = /^\.{0,2}\//.test(specifier);
            const target = resolved ?? (isRelative ? fromDirectoryOf(fileName, specifier) : "");
            const isSource = resolved !== undefined && /(?<!\.d)\.[cm]?tsx?$/.test(resolved);
            if (isOutput(target, outputs) || (isOfChangedPackage && !isSource)) unfollowed.push(fileName);
            if (resolved && !resolved.includes("/node_modules/")) files.add(resolved);
        }
    }
    return { files, unfollowed, isChanged: [...changedFiles].some((fileName) => files.has(fileName)) };
}

/** The names of the packages that the files belong to, by which another project can import them. */
function packageNamesAround(fileNames: ReadonlySet<string>, repository: string): string[] {
    const directories = new Set<string>();
    for (const fileName of fileNames) {
        let directory = path.posix.dirname(fileName);
        while (directory.startsWith(repository) && !directories.has(directory)) {
            directories.add(directory);
            directory = path.posix.dirname(directory);
        }
    }
    return [...directories]
        .map((directory) => ts.sys.readFile(`${directory}/package.json`))
        .map((text): unknown => text && ts.parseConfigFileTextToJson("package.json", text).config?.name)
        .filter((name): name is string => typeof name === "string" && name !== "");
}
