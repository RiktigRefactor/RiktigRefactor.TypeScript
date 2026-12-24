import * as path from "node:path";
import ts from "typescript";
import { memberNameText } from "./methodSupport.js";
import { type NamedSite, siteOf } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * A call that gives a module other exports in a test, such as `mock.module("./rates.js", { namedExports: { rate } })`
 * of node:test, `jest.mock("./rates", () => ({ rate }))`, and the same of Vitest and similar libraries.
 */
interface ModuleMock {
    call: ts.CallExpression;
    /** The files of the workspace that the call replaces, as far as strings in it name them. */
    replacedFiles: string[];
}

const mockingFunction = /mock|^module$|proxyquire|rewire|^replace(Esm)?$|stub/i;
const notMockingFunction = /unmock|dontMock|actual|importMock|requireMock|isMock|(clear|reset|restore)\w*mocks?$/i;

function findModuleMocks(program: ts.Program, workspace: Workspace): ModuleMock[] {
    const mocks: ModuleMock[] = [];
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        forEachDescendant(sourceFile, (node) => {
            if (!ts.isCallExpression(node) || node.arguments.length === 0) return;
            const callee = node.expression;
            let name: string | undefined;
            if (ts.isIdentifier(callee)) name = callee.text;
            else if (ts.isPropertyAccessExpression(callee)) name = callee.name.text;
            if (name === undefined || !mockingFunction.test(name) || notMockingFunction.test(name)) return;
            const named = [...modulesNamedIn(workspace, node.arguments[0]), ...modulesNamedByKeys(workspace, node)];
            const resolved = named.filter((module) => module !== undefined);
            const isOfPackage = named.length > 0 && named.length === resolved.length && !resolved.some(isInWorkspace);
            if (named.length === 0 || isOfPackage) return;
            mocks.push({ call: node, replacedFiles: resolved.filter(isInWorkspace) });
        });
    }
    return mocks;

    function isInWorkspace(fileName: string) {
        return workspace.files.has(fileName);
    }
}

/** What the strings in the expression resolve to, with undefined for one that looks like a module and is not found. */
function modulesNamedIn(workspace: Workspace, expression: ts.Expression): (string | undefined)[] {
    const modules: (string | undefined)[] = [];
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) modules.push(resolveMocked(workspace, node));
        else ts.forEachChild(node, visit);
    };
    visit(expression);
    return modules;
}

/** `proxyquire("./price", { "./rates": { rate } })` names the modules that it replaces by keys. */
function modulesNamedByKeys(workspace: Workspace, call: ts.CallExpression): (string | undefined)[] {
    return call.arguments
        .filter(ts.isObjectLiteralExpression)
        .flatMap((literal) => literal.properties)
        .map((property) => property.name)
        .filter((name) => name !== undefined && ts.isStringLiteral(name) && /^\.{1,2}\//.test(name.text))
        .map((name) => resolveMocked(workspace, name as ts.StringLiteral));
}

/** Test tools resolve a module as a bundler does, so without the extension that Node.js needs. */
function resolveMocked(workspace: Workspace, name: ts.StringLiteralLike): string | undefined {
    const { fileName } = name.getSourceFile();
    if (name.text.startsWith("node:")) return name.text;
    return (workspace.resolveModuleNamed(name.text, fileName) ?? workspace.resolveAsBundler(name.text, fileName))
        ?.resolvedFileName;
}

/**
 * Finds one of the names as a key of what a mock gives in place of a module of the workspace.
 * Nothing connects such a key with the export or member that it stands in for.
 */
export function findNameInMocks(
    program: ts.Program,
    workspace: Workspace,
    names: readonly string[],
    isAlsoChanged: (name: ts.Node) => boolean = () => false,
): NamedSite | undefined {
    let found: NamedSite | undefined;
    const visited = new Set<ts.Node>();
    const checker = program.getTypeChecker();
    const visit = (node: ts.Node) => {
        if (found || visited.has(node)) return;
        visited.add(node);
        if ((ts.isObjectLiteralElement(node) || ts.isClassElement(node)) && node.name) {
            const text = memberNameText(node.name as ts.PropertyName);
            if (text !== undefined && names.includes(text) && !isAlsoChanged(node.name)) {
                found = { name: text, site: siteOf(node.getSourceFile(), node.name) };
                return;
            }
        }
        if (ts.isIdentifier(node) && !ts.isPropertyAccessExpression(node.parent)) followToValue(node);
        ts.forEachChild(node, visit);
    };
    const followToValue = (use: ts.Identifier) => {
        let symbol = ts.isShorthandPropertyAssignment(use.parent)
            ? checker.getShorthandAssignmentValueSymbol(use.parent)
            : checker.getSymbolAtLocation(use);
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
        const declaration = symbol?.valueDeclaration;
        if (!declaration || !workspace.files.has(declaration.getSourceFile().fileName)) return;
        if (ts.isVariableDeclaration(declaration) && declaration.initializer) visit(declaration.initializer);
        else if (ts.isFunctionDeclaration(declaration) || ts.isClassDeclaration(declaration)) visit(declaration);
    };
    for (const { call } of findModuleMocks(program, workspace)) call.arguments.slice(1).forEach(visit);
    return found;
}

/** The module that a file under `__mocks__` stands in for, or the one that stands in for the file. */
function manualMockCounterparts(workspace: Workspace, fileName: string): string[] {
    const withoutExtension = (name: string) => name.replace(/\.[cm]?[jt]sx?$/, "");
    const { dir, base } = path.posix.parse(fileName);
    const isMock = path.posix.basename(dir) === "__mocks__";
    const counterpart = path.posix.join(dir, isMock ? ".." : "__mocks__", withoutExtension(base));
    return [...workspace.files.keys()].filter((other) => withoutExtension(other) === counterpart);
}

/** Finds one of the names among what the manual mock of the file, or the module it mocks, declares. */
export function findNameInManualMock(
    program: ts.Program,
    workspace: Workspace,
    fileName: string,
    names: readonly string[],
): NamedSite | undefined {
    for (const counterpart of manualMockCounterparts(workspace, fileName)) {
        const sourceFile = program.getSourceFile(counterpart);
        if (!sourceFile) continue;
        let found: NamedSite | undefined;
        forEachDescendant(sourceFile, (node) => {
            const name = (node as ts.NamedDeclaration).name;
            const text = name && memberNameText(name as ts.PropertyName);
            if (!found && text !== undefined && names.includes(text))
                found = { name: text, site: siteOf(sourceFile, name!) };
        });
        if (found) return found;
    }
    return undefined;
}

/** Finds where a test replaces one of the files, or a module that exports something of it, by a mock. */
export function findMockOf(program: ts.Program, workspace: Workspace, fileNames: readonly string[]) {
    const checker = program.getTypeChecker();
    for (const fileName of fileNames) {
        const [counterpart] = manualMockCounterparts(workspace, fileName);
        if (counterpart) return { fileName: counterpart, start: 0, end: 0 };
    }
    for (const { call, replacedFiles } of findModuleMocks(program, workspace)) {
        const providing = replacedFiles.flatMap((replaced) => {
            const module = checker.getSymbolAtLocation(program.getSourceFile(replaced)!);
            const exported = module ? checker.getExportsOfModule(module) : [];
            const declaring = exported.flatMap((symbol) => {
                const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
                return (target.declarations ?? []).map((declaration) => declaration.getSourceFile().fileName);
            });
            return [replaced, ...declaring];
        });
        if (fileNames.some((fileName) => providing.includes(fileName))) return siteOf(call.getSourceFile(), call);
    }
    return undefined;
}
