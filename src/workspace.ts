import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";

/** A problem with what the user asked for, such as a missing tsconfig or a file outside the workspace; not a bug in the tool. */
export class RequestError extends Error {}

export const defaultCompilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2023,
    lib: ["lib.es2023.d.ts"],
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    types: [],
    noEmit: true,
};

/** The source files of a workspace held in memory, keyed by absolute path with `/` separators. */
export class Workspace {
    readonly root: string;
    readonly files: ReadonlyMap<string, string>;
    readonly compilerOptions: ts.CompilerOptions;
    /** Absent for a workspace that is only in memory. */
    readonly tsconfig?: string;
    private readonly filesOfOtherProjects = new Map<string, string>();
    /** Absent for a workspace that is only in memory: then no file under the root but `files` exists. */
    private readonly disk?: FilesOnDisk;
    private readonly host: WorkspaceHost;
    private service?: ts.LanguageService;
    private revealed?: Workspace;
    /** Several checks look at the same change, and each would type-check it again. */
    private lastChanged?: { changed: ReadonlyMap<string, string>; workspace: Workspace };

    constructor(
        root: string,
        files: ReadonlyMap<string, string>,
        compilerOptions: ts.CompilerOptions,
        disk?: FilesOnDisk,
        tsconfig?: string,
    ) {
        this.tsconfig = tsconfig;
        this.root = toForwardSlashes(path.resolve(root));
        this.files = files;
        this.compilerOptions = compilerOptions;
        this.disk = disk;
        this.host = new WorkspaceHost(this, disk);
    }

    static fromRelativeFiles(
        root: string,
        relativeFiles: ReadonlyMap<string, string>,
        options = defaultCompilerOptions,
    ) {
        const absoluteRoot = toForwardSlashes(path.resolve(root));
        const files = new Map<string, string>();
        for (const [relative, text] of relativeFiles) files.set(`${absoluteRoot}/${relative}`, text);
        return new Workspace(absoluteRoot, files, options);
    }

    /** Holds every source file that the compiler reads for the project, also those that the tsconfig doesn't list. */
    static fromTsconfig(tsconfigPath: string): Workspace {
        return Workspace.load(tsconfigPath, path.dirname(path.resolve(tsconfigPath)));
    }

    /** Another project of the repository, with paths relative to the root of this workspace. */
    loadOtherProject(tsconfigPath: string, repository: string): Workspace {
        return Workspace.load(tsconfigPath, this.root, repository);
    }

    private static load(tsconfigPath: string, root: string, repository = root): Workspace {
        const absoluteConfig = path.resolve(tsconfigPath);
        const config = ts.readConfigFile(absoluteConfig, ts.sys.readFile);
        if (config.error) throw new RequestError(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
        const parsed = ts.parseJsonConfigFileContent(
            config.config,
            ts.sys,
            path.dirname(absoluteConfig),
            undefined,
            absoluteConfig,
        );
        const options = { ...parsed.options, noEmit: true };
        const read = (fileName: string) => fs.readFileSync(fileName, "utf8");
        const listed = parsed.fileNames.map((fileName) => toForwardSlashes(path.resolve(fileName)));
        const files = new Map(listed.map((fileName) => [fileName, read(fileName)]));
        const disk = new FilesOnDisk(toForwardSlashes(repository), new Set(listed));
        const program = new Workspace(root, files, options, disk).createLanguageService().getProgram()!;
        const allFiles = new Map(files);
        for (const sourceFile of program.getSourceFiles()) {
            const { fileName } = sourceFile;
            const isOfPackage = program.isSourceFileDefaultLibrary(sourceFile) || fileName.includes("/node_modules/");
            if (!isOfPackage && !allFiles.has(fileName)) allFiles.set(fileName, read(fileName));
        }
        return new Workspace(root, allFiles, options, disk, toForwardSlashes(absoluteConfig));
    }

    /**
     * Why the tool must not change the file, although the program holds it, or undefined when it can.
     * A file outside the root that the tsconfig doesn't list is another project's, and data can have other readers.
     */
    reasonNotToEdit(fileName: string): string | undefined {
        const name = this.relativePath(fileName);
        if (fileName.endsWith(".json")) return `${name} is data, which other code can read too`;
        if (!this.disk || !this.files.has(fileName)) return undefined;
        if (!this.disk.listedFiles.has(fileName)) {
            if (!fileName.startsWith(this.root + "/")) return `${name} is outside the workspace`;
            if (isDeclarationFileName(fileName))
                return `${name} is a declaration file that the tsconfig doesn't list, so a build may have written it`;
        }
        const realPath = this.disk.realPath(fileName);
        const alias = [...this.files.keys()].find(
            (other) => other !== fileName && this.disk!.realPath(other) === realPath,
        );
        return alias && `${name} and ${this.relativePath(alias)} are the same file, through a symbolic link`;
    }

    /** The declaration files that the program reads although the tsconfig doesn't list them, such as a build's output. */
    unlistedDeclarationFiles(): string[] {
        const listed = this.disk?.listedFiles;
        return listed ? [...this.files.keys()].filter((name) => !listed.has(name) && isDeclarationFileName(name)) : [];
    }

    /** What the compiler resolves the specifier of an import, a `require` or an `import()` to. */
    resolveModule(specifier: ts.StringLiteralLike): ts.ResolvedModuleFull | undefined {
        const file = specifier.getSourceFile();
        const mode = ts.getModeForUsageLocation(file, specifier, this.compilerOptions);
        return this.resolveModuleNamed(specifier.text, file.fileName, mode);
    }

    resolveModuleNamed(name: string, fromFile: string, mode?: ts.ResolutionMode): ts.ResolvedModuleFull | undefined {
        return ts.resolveModuleName(name, fromFile, this.compilerOptions, this.host, undefined, undefined, mode)
            .resolvedModule;
    }

    /** Resolves without the rules that are only of Node.js, such as that a relative path needs an extension. */
    resolveAsBundler(name: string, fromFile: string): ts.ResolvedModuleFull | undefined {
        const options = {
            ...this.compilerOptions,
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.Bundler,
        };
        return ts.resolveModuleName(name, fromFile, options, this.host).resolvedModule;
    }

    /** Gives the text of a file that a change edits although only another project of the repository has it. */
    addFileOfAnotherProject(fileName: string, text: string) {
        if (!this.files.has(fileName)) this.filesOfOtherProjects.set(fileName, text);
    }

    /** The text of a file of the workspace, or of another project that a change edits too. */
    textOf(fileName: string): string | undefined {
        return this.files.get(fileName) ?? this.filesOfOtherProjects.get(fileName);
    }

    readFile(fileName: string): string | undefined {
        return this.host.readFile(fileName);
    }

    fileExists(fileName: string): boolean {
        return this.host.fileExists(fileName);
    }

    relativePath(fileName: string): string {
        return path.posix.relative(this.root, fileName);
    }

    absolutePath(relativeOrAbsolute: string): string {
        return toForwardSlashes(path.resolve(this.root, relativeOrAbsolute));
    }

    withChangedFiles(changed: ReadonlyMap<string, string>): Workspace {
        const last = this.lastChanged;
        const isSameAsLast =
            last?.changed.size === changed.size &&
            [...changed].every(([fileName, text]) => last.changed.get(fileName) === text);
        if (last && isSameAsLast) return last.workspace;
        const files = new Map(this.files);
        for (const [fileName, text] of changed) files.set(fileName, text);
        const workspace = new Workspace(this.root, files, this.compilerOptions, this.disk);
        this.lastChanged = { changed: new Map(changed), workspace };
        return workspace;
    }

    /**
     * The same files at the same positions, with the errors that the workspace hides: those in JavaScript, and after
     * `@ts-nocheck`, `@ts-ignore` and `@ts-expect-error`. It is this workspace if none can be hidden.
     */
    withHiddenErrors(): Workspace {
        if (this.revealed) return this.revealed;
        const files = new Map<string, string>();
        for (const [fileName, text] of this.files)
            files.set(fileName, text.replace(/@ts-(?=nocheck|ignore|expect-error)/g, "@ts_"));
        const isSuppressed = [...files].some(([fileName, text]) => text !== this.files.get(fileName));
        const hasUncheckedJavaScript =
            !this.compilerOptions.checkJs && [...files.keys()].some((fileName) => /\.[cm]?jsx?$/.test(fileName));
        this.revealed = this;
        if (isSuppressed || hasUncheckedJavaScript)
            this.revealed = new Workspace(this.root, files, { ...this.compilerOptions, checkJs: true }, this.disk);
        return this.revealed;
    }

    /** The one service of this workspace, whose files never change. */
    createLanguageService(): ts.LanguageService {
        return (this.service ??= ts.createLanguageService(this.host, sharedDocumentRegistry));
    }
}

export function toForwardSlashes(fileName: string): string {
    return fileName.replace(/\\/g, "/");
}

function isDeclarationFileName(fileName: string): boolean {
    return /\.d\.([^./]+\.)?[cm]?ts$/.test(fileName);
}

class FilesOnDisk {
    private readonly root: string;
    private readonly realRoot: string;
    readonly listedFiles: ReadonlySet<string>;
    private readonly realPaths = new Map<string, string>();

    constructor(root: string, listedFiles: ReadonlySet<string>) {
        this.root = root;
        this.listedFiles = listedFiles;
        this.realRoot = toForwardSlashes(ts.sys.realpath!(root));
    }

    /** The path without symbolic links, but under the root as the workspace names it, which can be a link itself. */
    realPath(fileName: string): string {
        let real = this.realPaths.get(fileName);
        if (real === undefined) {
            real = toForwardSlashes(ts.sys.realpath!(fileName));
            if (real.startsWith(this.realRoot + "/")) real = this.root + real.slice(this.realRoot.length);
            this.realPaths.set(fileName, real);
        }
        return real;
    }
}

const sharedDocumentRegistry = ts.createDocumentRegistry(ts.sys.useCaseSensitiveFileNames);

class WorkspaceHost implements ts.LanguageServiceHost {
    private readonly workspace: Workspace;
    private readonly disk: FilesOnDisk | undefined;
    private settings?: ts.CompilerOptions;
    private readonly versions = new Map<string, string>();
    /** Without it the compiler takes a package that a workspace links into node_modules for an installed one. */
    readonly realpath?: (fileName: string) => string;

    constructor(workspace: Workspace, disk: FilesOnDisk | undefined) {
        this.workspace = workspace;
        this.disk = disk;
        if (disk) this.realpath = (fileName) => disk.realPath(fileName);
    }

    /** As the workspace has them, but able to emit, which shows what the compiler keeps; nothing is written. */
    getCompilationSettings(): ts.CompilerOptions {
        const { compilerOptions, root } = this.workspace;
        return (this.settings ??= {
            ...compilerOptions,
            noEmit: false,
            noEmitOnError: false,
            emitDeclarationOnly: false,
            outDir: compilerOptions.outDir ?? `${root}/riktig-output-that-is-never-written`,
        });
    }
    getScriptFileNames() {
        return [...this.workspace.files.keys()];
    }
    /** The registry keeps a parsed file until its version changes, also from one workspace to the next. */
    getScriptVersion(fileName: string) {
        let version = this.versions.get(fileName);
        if (version === undefined) {
            version = hashText(this.readFile(fileName) ?? "");
            this.versions.set(fileName, version);
        }
        return version;
    }
    getScriptSnapshot(fileName: string) {
        const text = this.readFile(fileName);
        if (text === undefined) return undefined;
        return ts.ScriptSnapshot.fromString(text);
    }
    getCurrentDirectory() {
        return this.workspace.root;
    }
    getDefaultLibFileName(options: ts.CompilerOptions) {
        return ts.getDefaultLibFilePath(options);
    }
    fileExists(fileName: string) {
        return this.workspace.files.has(fileName) || (this.isReadFromDisk(fileName) && ts.sys.fileExists(fileName));
    }
    readFile(fileName: string) {
        const text = this.workspace.files.get(fileName);
        if (text !== undefined) return text;
        if (this.isReadFromDisk(fileName)) return ts.sys.readFile(fileName);
        return undefined;
    }
    directoryExists(directoryName: string) {
        return ts.sys.directoryExists(directoryName) || this.workspaceHasDirectory(directoryName);
    }
    getDirectories(directoryName: string) {
        return ts.sys.getDirectories(directoryName);
    }

    useCaseSensitiveFileNames() {
        return ts.sys.useCaseSensitiveFileNames;
    }

    /** In a workspace in memory, a file under the root that it doesn't hold does not exist, whatever is on disk. */
    private isReadFromDisk(fileName: string): boolean {
        return this.disk !== undefined || isOutsideRoot(this.workspace, fileName);
    }

    private workspaceHasDirectory(directoryName: string) {
        const prefix = toForwardSlashes(directoryName).replace(/\/?$/, "/");
        for (const fileName of this.workspace.files.keys()) if (fileName.startsWith(prefix)) return true;
        return false;
    }
}

function isOutsideRoot(workspace: Workspace, fileName: string) {
    return !toForwardSlashes(fileName).startsWith(workspace.root + "/") || fileName.includes("/node_modules/");
}

function hashText(text: string): string {
    return crypto.createHash("sha256").update(text).digest("hex");
}
