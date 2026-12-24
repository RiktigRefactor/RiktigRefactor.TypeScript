import ts from "typescript";
import { locationOf } from "./edits.js";
import type { Warning } from "./protocol.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * One `visible-outside-workspace` warning for each of the declarations that code outside the workspace could be using.
 * `outsideCodeWouldSee` completes "Code outside the workspace could be using `name`, and would see …".
 */
export function visibleOutsideWarnings(
    workspace: Workspace,
    program: ts.Program,
    declarations: readonly ts.NamedDeclaration[],
    outsideCodeWouldSee: string,
): Warning[] {
    let reachable: ReadonlySet<ts.Declaration> | undefined;
    const warnings: Warning[] = [];
    for (const declaration of declarations) {
        const name = declaration.name;
        if (!name) continue;
        reachable ??= declarationsReachableFromOutside(workspace, program);
        if (!reachable.has(declaration)) continue;
        const sourceFile = declaration.getSourceFile();
        warnings.push({
            code: "visible-outside-workspace",
            message: `Code outside the workspace could be using \`${name.getText(sourceFile)}\`, and would see ${outsideCodeWouldSee}.`,
            location: locationOf(workspace, sourceFile.fileName, name.getStart(sourceFile), name.end),
        });
    }
    return warnings;
}

/** Deeper than this, types are generic expansions of ones already seen. */
const deepestType = 10;

/**
 * The declarations of what modules export and scripts declare globally, of the members of their types that are not
 * private, and of what those give access to. A call can't name a parameter, so only a parameter property is among them.
 */
function declarationsReachableFromOutside(workspace: Workspace, program: ts.Program): ReadonlySet<ts.Declaration> {
    const checker = program.getTypeChecker();
    const roots: ts.Symbol[] = [];
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
        if (moduleSymbol) {
            roots.push(...checker.getExportsOfModule(moduleSymbol));
        } else {
            roots.push(...globalsDeclaredIn(checker, sourceFile));
        }
        // `declare global` in a module.
        forEachDescendant(sourceFile, (node) => {
            if (ts.isModuleDeclaration(node) && node.flags & ts.NodeFlags.GlobalAugmentation && node.body) {
                roots.push(...globalsDeclaredIn(checker, node.body));
            }
        });
    }
    return declarationsReachableFrom(workspace, checker, roots);
}

/**
 * The declarations of what the symbols give access to: members that are not private, and the types of parameters
 * and results.
 */
export function declarationsReachableFrom(
    workspace: Workspace,
    checker: ts.TypeChecker,
    roots: readonly ts.Symbol[],
): ReadonlySet<ts.Declaration> {
    const reachable = new Set<ts.Declaration>();
    const visitedSymbols = new Set<ts.Symbol>();
    const visitedTypes = new Set<ts.Type>();

    const isInWorkspace = (symbol: ts.Symbol) =>
        (symbol.declarations ?? []).some((declaration) => workspace.files.has(declaration.getSourceFile().fileName));

    const add = (symbol: ts.Symbol) => {
        for (const declaration of symbol.declarations ?? []) reachable.add(declaration);
    };

    const visitSymbol = (symbol: ts.Symbol, depth: number) => {
        if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
        if (visitedSymbols.has(symbol) || !isInWorkspace(symbol)) return;
        visitedSymbols.add(symbol);
        add(symbol);
        if (symbol.flags & ts.SymbolFlags.Module) {
            for (const exported of checker.getExportsOfModule(symbol)) visitSymbol(exported, depth);
        }
        if (symbol.flags & ts.SymbolFlags.Type) visitType(checker.getDeclaredTypeOfSymbol(symbol), depth);
        if (symbol.flags & ts.SymbolFlags.Value) visitType(checker.getTypeOfSymbol(symbol), depth);
    };

    const visitType = (type: ts.Type, depth: number) => {
        if (depth > deepestType || visitedTypes.has(type)) return;
        visitedTypes.add(type);
        const next = depth + 1;
        if (type.isUnionOrIntersection()) for (const part of type.types) visitType(part, next);
        if (type.aliasSymbol) visitSymbol(type.aliasSymbol, next);
        for (const argument of type.aliasTypeArguments ?? []) visitType(argument, next);
        if (!(type.flags & ts.TypeFlags.Object)) return;
        for (const argument of checker.getTypeArguments(type as ts.TypeReference)) visitType(argument, next);
        const symbol = type.getSymbol();
        // The members of a library type are not the workspace's.
        if (symbol && !isInWorkspace(symbol)) return;
        if (symbol) visitSymbol(symbol, next);
        if (type.isClassOrInterface()) for (const base of checker.getBaseTypes(type)) visitType(base, next);
        for (const signature of [...type.getCallSignatures(), ...type.getConstructSignatures()]) {
            visitType(signature.getReturnType(), next);
            for (const parameter of signature.parameters) visitType(checker.getTypeOfSymbol(parameter), next);
        }
        for (const property of type.getProperties()) {
            if (isPrivate(property)) continue;
            add(property);
            visitType(checker.getTypeOfSymbol(property), next);
        }
    };

    for (const root of roots) visitSymbol(root, 0);
    return reachable;
}

function globalsDeclaredIn(checker: ts.TypeChecker, container: ts.Node): ts.Symbol[] {
    const symbols: ts.Symbol[] = [];
    const visit = (node: ts.Node) => {
        if (ts.isVariableDeclarationList(node) || ts.isVariableStatement(node)) {
            ts.forEachChild(node, visit);
            return;
        }
        const name = ts.getNameOfDeclaration(node as ts.Declaration);
        const symbol = name && checker.getSymbolAtLocation(name);
        if (symbol) symbols.push(symbol);
    };
    ts.forEachChild(container, visit);
    return symbols;
}

/** A `private` or `#` member, which outside code can't name. */
function isPrivate(property: ts.Symbol): boolean {
    return (property.declarations ?? []).some(
        (declaration) =>
            (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Private) !== 0 ||
            ((declaration as ts.NamedDeclaration).name !== undefined &&
                ts.isPrivateIdentifier((declaration as ts.NamedDeclaration).name!)),
    );
}
