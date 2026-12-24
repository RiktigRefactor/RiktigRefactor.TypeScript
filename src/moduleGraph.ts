import * as path from "node:path";
import ts from "typescript";
import { isImportOrExportName } from "./cursorSupport.js";
import { runsNoCode } from "./inertCode.js";
import { type Analysis, findReferences } from "./methodSupport.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * True when code can call the file's functions before any of its statements ran:
 * a module of an import cycle with the file can run first, and does more than declare something.
 */
export function isUsableBeforeItsModuleRan(program: ts.Program, workspace: Workspace, fileName: string): boolean {
    if (!canLoad(program, workspace, fileName, fileName)) return false;
    return [...workspace.files.keys()].some(
        (other) =>
            !program.getSourceFile(other)?.statements.every(runsNoCode) &&
            canLoad(program, workspace, fileName, other) &&
            canLoad(program, workspace, other, fileName),
    );
}

/**
 * True when loading the first file loads the second one, directly or through other modules of the workspace.
 * An import that does not resolve could load any of them.
 */
export function canLoad(program: ts.Program, workspace: Workspace, fromFile: string, toFile: string): boolean {
    const visited = new Set<string>();
    const pending = [fromFile];
    for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
        const loaded = modulesLoadedBy(program, workspace, current);
        if (loaded === "unknown") return true;
        for (const file of loaded) {
            if (file === toFile) return true;
            if (visited.has(file)) continue;
            visited.add(file);
            pending.push(file);
        }
    }
    return false;
}

const loadedModulesCache = new WeakMap<ts.Program, Map<string, readonly string[] | "unknown">>();

/** Includes imports that the compiler drops because only types use them, so it can name more modules than run. */
function modulesLoadedBy(program: ts.Program, workspace: Workspace, fileName: string): readonly string[] | "unknown" {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile || !workspace.files.has(fileName)) return [];
    let cache = loadedModulesCache.get(program);
    if (!cache) loadedModulesCache.set(program, (cache = new Map()));
    let loaded = cache.get(fileName);
    if (!loaded) {
        const specifiers = specifiersIn(sourceFile, isLoad);
        loaded = specifiers
            .map((specifier) => workspace.resolveModule(specifier)?.resolvedFileName)
            .filter((resolved) => resolved !== undefined && workspace.files.has(resolved)) as string[];
        if (specifiers.some((specifier) => isUnresolved(program, workspace, specifier))) loaded = "unknown";
        cache.set(fileName, loaded);
    }
    return loaded;
}

/** The names of modules in imports, exports, `require` and `import()`, whose statement or call `matches`. */
function specifiersIn(sourceFile: ts.SourceFile, matches: (node: ts.Node) => boolean): ts.StringLiteralLike[] {
    const specifiers: ts.StringLiteralLike[] = [];
    forEachDescendant(sourceFile, (node) => {
        const specifier = specifierOf(node);
        if (specifier && ts.isStringLiteralLike(specifier) && matches(node)) specifiers.push(specifier);
    });
    return specifiers;
}

function specifierOf(node: ts.Node): ts.Node | undefined {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
    if (ts.isExternalModuleReference(node)) return node.expression;
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal;
    return ts.isCallExpression(node) && isImportOrRequire(node.expression) ? node.arguments[0] : undefined;
}

function isLoad(node: ts.Node): boolean {
    if (ts.isImportDeclaration(node)) return !node.importClause?.isTypeOnly;
    if (ts.isExportDeclaration(node)) return !node.isTypeOnly;
    return !ts.isImportTypeNode(node);
}

/** An import of code of this project that the compiler finds no file for, or only JavaScript that it does not read. */
export function findUnresolvedImport(program: ts.Program, workspace: Workspace): ts.StringLiteralLike | undefined {
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        const unresolved = specifiersIn(sourceFile, () => true).find((specifier) =>
            isUnresolved(program, workspace, specifier),
        );
        if (unresolved) return unresolved;
    }
    return undefined;
}

function isUnresolved(program: ts.Program, workspace: Workspace, specifier: ts.StringLiteralLike): boolean {
    const resolved = workspace.resolveModule(specifier);
    if (resolved && workspace.files.has(resolved.resolvedFileName)) return false;
    // An ambient module, such as `declare module "*.svg"`.
    if (program.getTypeChecker().getSymbolAtLocation(specifier)) return false;
    if (resolved) return !resolved.resolvedFileName.includes("/node_modules/") && !resolved.isExternalLibraryImport;
    const { text } = specifier;
    if (/^\.{0,2}\//.test(text)) {
        const directory = path.posix.dirname(specifier.getSourceFile().fileName);
        // Something that a bundler loads, such as a style sheet.
        return !workspace.fileExists(path.posix.resolve(directory, text.replace(/\?.*$/, "")));
    }
    if (text.startsWith("#")) return true;
    const aliases = Object.keys(workspace.compilerOptions.paths ?? {}).filter((pattern) => pattern !== "*");
    if (aliases.some((pattern) => text.startsWith(pattern.replace(/\*.*$/, "")))) return true;
    return packagesOf(workspace).some((name) => text === name || text.startsWith(name + "/"));
}

const packagesCache = new WeakMap<Workspace, string[]>();

/** The names of the packages that the workspace's files belong to; one can import another through a link. */
function packagesOf(workspace: Workspace): string[] {
    const cached = packagesCache.get(workspace);
    if (cached) return cached;
    const directories = new Set<string>();
    for (const fileName of workspace.files.keys()) {
        let directory = path.posix.dirname(fileName);
        while (directory.startsWith(workspace.root) && !directories.has(directory)) {
            directories.add(directory);
            directory = path.posix.dirname(directory);
        }
    }
    const names: string[] = [];
    for (const directory of directories) {
        const text = workspace.readFile(`${directory}/package.json`);
        const name: unknown = text && ts.parseConfigFileTextToJson("package.json", text).config?.name;
        if (typeof name === "string" && name !== "") names.push(name);
    }
    packagesCache.set(workspace, names);
    return names;
}

function isImportOrRequire(callee: ts.Expression): boolean {
    return callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require");
}

/** True when some binding of the import is used as a value, so the compiler keeps the import. */
export function importIsRetained(analysis: Analysis, workspace: Workspace, clause: ts.ImportClause): boolean {
    if (workspace.compilerOptions.verbatimModuleSyntax) return true;
    const names: ts.Identifier[] = [];
    if (clause.name) names.push(clause.name);
    if (clause.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) names.push(clause.namedBindings.name);
        else for (const element of clause.namedBindings.elements) names.push(element.name);
    }
    for (const name of names) {
        const symbol = analysis.checker.getSymbolAtLocation(name);
        const declaration = symbol?.declarations?.[0];
        if (!declaration) continue;
        for (const reference of findReferences(analysis, workspace, declaration)) {
            if (
                reference === name ||
                isImportOrExportName(reference) ||
                reference.getSourceFile() !== clause.getSourceFile()
            )
                continue;
            let inType = false;
            for (
                let current: ts.Node | undefined = reference;
                current && !ts.isStatement(current);
                current = current.parent
            ) {
                if (ts.isTypeNode(current) && !ts.isExpressionWithTypeArguments(current)) inType = true;
            }
            if (!inType) return true;
        }
    }
    return false;
}
