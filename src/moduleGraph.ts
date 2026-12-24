import ts from "typescript";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * True when loading the file can load the file itself again, directly or through other modules.
 * Then another module of the cycle can run first and call the file's functions before any of its statements ran.
 */
export function isInImportCycle(program: ts.Program, workspace: Workspace, fileName: string): boolean {
    return canLoad(program, workspace, fileName, fileName);
}

/** True when loading the first file loads the second one, directly or through other modules of the workspace. */
export function canLoad(program: ts.Program, workspace: Workspace, fromFile: string, toFile: string): boolean {
    const visited = new Set<string>();
    const pending = [fromFile];
    for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
        for (const loaded of modulesLoadedBy(program, workspace, current)) {
            if (loaded === toFile) return true;
            if (visited.has(loaded)) continue;
            visited.add(loaded);
            pending.push(loaded);
        }
    }
    return false;
}

const loadedModulesCache = new WeakMap<ts.SourceFile, readonly string[]>();

/** Includes imports that the compiler drops because only types use them, so it can name more modules than run. */
function modulesLoadedBy(program: ts.Program, workspace: Workspace, fileName: string): readonly string[] {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile || !workspace.files.has(fileName)) return [];
    const cached = loadedModulesCache.get(sourceFile);
    if (cached) return cached;
    const loaded: string[] = [];
    forEachDescendant(sourceFile, (node) => {
        const specifier = specifierLoadedBy(node);
        const resolved = specifier && resolveModule(workspace, fileName, specifier.text);
        if (resolved !== undefined && workspace.files.has(resolved)) loaded.push(resolved);
    });
    loadedModulesCache.set(sourceFile, loaded);
    return loaded;
}

function specifierLoadedBy(node: ts.Node): ts.StringLiteralLike | undefined {
    let specifier: ts.Expression | undefined;
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) specifier = node.moduleSpecifier;
    else if (ts.isExportDeclaration(node) && !node.isTypeOnly) specifier = node.moduleSpecifier;
    else if (ts.isExternalModuleReference(node)) specifier = node.expression;
    else if (ts.isCallExpression(node) && isImportOrRequire(node.expression)) specifier = node.arguments[0];
    return specifier && ts.isStringLiteralLike(specifier) ? specifier : undefined;
}

function isImportOrRequire(callee: ts.Expression): boolean {
    return callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require");
}

/** The absolute path of the file that the specifier names, if it names one. */
export function resolveModule(workspace: Workspace, fromFile: string, specifier: string): string | undefined {
    const host: ts.ModuleResolutionHost = {
        fileExists: (fileName) => workspace.files.has(fileName) || ts.sys.fileExists(fileName),
        readFile: (fileName) => workspace.files.get(fileName) ?? ts.sys.readFile(fileName),
    };
    return ts.resolveModuleName(specifier, fromFile, workspace.compilerOptions, host).resolvedModule?.resolvedFileName;
}
