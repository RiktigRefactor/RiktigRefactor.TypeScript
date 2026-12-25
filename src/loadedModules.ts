import ts from "typescript";
import type { Analysis } from "./methodSupport.js";
import { isParenthesesOrTypeAssertion } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/** What to look for in the uses of module objects whose type does not say which module they are. */
export interface ModuleObjects {
    /** The files whose exports change. */
    files: ReadonlySet<string>;
    /** True for a node whose type says that it is one of the modules; the uses of those are checked apart. */
    isKnownModule(node: ts.Node): boolean;
    /** True when taking the export by its name matters too. `onlyFrom` are the files it is loaded from, if known. */
    isNameChanged(name: string, nameNode: ts.Node, onlyFrom: readonly string[] | undefined): boolean;
}

/**
 * Finds where an object that may be one of the modules is used other than as `module.name`, `module["name"]`, or
 * `{ name } = module`: anything else could list its exports, or change one of them. Such an object comes from
 * `import(…)` or `require(…)`, or is `exports`, `module.exports` or the top-level `this` of a CommonJS module.
 */
export function findModuleObjectUsedAsWhole(
    analysis: Analysis,
    workspace: Workspace,
    objects: ModuleObjects,
): ts.Node | undefined {
    for (const fileName of workspace.files.keys()) {
        const sourceFile = analysis.program.getSourceFile(fileName);
        if (!sourceFile || sourceFile.isDeclarationFile) continue;
        const uses = new UsesInFile(analysis, workspace, objects, sourceFile);
        const found = uses.find();
        if (found) return found;
    }
    return undefined;
}

/** True when Node.js runs the file as an ES module, whose exports only the module itself can change. */
export function isEsModuleOfNode({ compilerOptions }: Workspace, sourceFile: ts.SourceFile): boolean {
    const module = compilerOptions.module ?? ts.ModuleKind.None;
    const isForNode = module >= ts.ModuleKind.Node16 && module <= ts.ModuleKind.NodeNext;
    return isForNode && sourceFile.impliedNodeFormat === ts.ModuleKind.ESNext;
}

class UsesInFile {
    private readonly checker: ts.TypeChecker;
    private readonly workspace: Workspace;
    private readonly objects: ModuleObjects;
    private readonly sourceFile: ts.SourceFile;
    /** `require`, and what `createRequire(…)` gave. */
    private readonly requires = new Set(["require"]);
    private readonly followed = new Set<ts.Symbol>();
    private readonly canBeCommonJs: boolean;
    private loadedFrom: readonly string[] | undefined;
    private isImported = false;

    constructor(
        { program, checker }: Analysis,
        workspace: Workspace,
        objects: ModuleObjects,
        sourceFile: ts.SourceFile,
    ) {
        this.checker = checker;
        this.workspace = workspace;
        this.objects = objects;
        this.sourceFile = sourceFile;
        this.canBeCommonJs = [...objects.files].some(
            (fileName) => !isEsModuleOfNode(workspace, program.getSourceFile(fileName)!),
        );
    }

    find(): ts.Node | undefined {
        let escape: ts.Node | undefined;
        forEachDescendant(this.sourceFile, (node) => {
            if (!ts.isCallExpression(node) || !isCreateRequire(node)) return;
            const { parent } = node;
            if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) this.requires.add(parent.name.text);
            else if (!(ts.isCallExpression(parent) && parent.expression === node)) escape ??= node;
        });
        const isChanged = this.objects.files.has(this.sourceFile.fileName);
        const isCommonJs = !isEsModuleOfNode(this.workspace, this.sourceFile);
        forEachDescendant(this.sourceFile, (node) => {
            if (!escape && ts.isCallExpression(node)) escape = this.checkLoad(node);
            if (!escape && ts.isIdentifier(node) && this.requires.has(node.text)) escape = this.checkRequire(node);
            if (!escape && isCommonJs) escape = this.checkOwnObject(node, isChanged);
        });
        return escape;
    }

    private checkLoad(call: ts.CallExpression): ts.Node | undefined {
        const { expression } = call;
        const isImport = expression.kind === ts.SyntaxKind.ImportKeyword;
        // `module.require(…)`
        const isMethod = ts.isPropertyAccessExpression(expression) && expression.name.text === "require";
        const isLoad =
            isImport ||
            (ts.isIdentifier(expression) && this.requires.has(expression.text)) ||
            (ts.isCallExpression(expression) && isCreateRequire(expression)) ||
            isMethod;
        const [specifier] = call.arguments;
        if (!isLoad || !specifier) return undefined;
        this.loadedFrom = this.filesNamedBy(specifier);
        if (this.loadedFrom && !this.loadedFrom.some((fileName) => this.objects.files.has(fileName))) return undefined;
        this.isImported = isImport;
        return isImport ? this.followPromise(call) : this.followValue(call);
    }

    /** What the specifier names, by its text or its type; undefined when it can be any module. */
    private filesNamedBy(specifier: ts.Expression): string[] | undefined {
        const type = this.checker.getTypeAtLocation(specifier);
        const parts = type.isUnion() ? type.types : [type];
        const files: string[] = [];
        for (const part of parts) {
            if (!part.isStringLiteral()) return undefined;
            const resolved =
                this.workspace.resolveModuleNamed(part.value, this.sourceFile.fileName, ts.ModuleKind.ESNext) ??
                this.workspace.resolveModuleNamed(part.value, this.sourceFile.fileName, ts.ModuleKind.CommonJS);
            if (resolved) {
                const { resolvedFileName: file } = resolved;
                // It can be what a build writes for a module of the workspace.
                if (!this.workspace.files.has(file) && !file.includes("/node_modules/")) return undefined;
                files.push(file);
            }
            // What nothing resolves is no module of the workspace when it is written in place, which is checked apart.
            else if (!ts.isStringLiteralLike(specifier) && /^[./#]/.test(part.value)) return undefined;
        }
        return files;
    }

    /** `await import(…)`, `import(…).then((module) => …)`, and a load whose result is not used. */
    private followPromise(promise: ts.Node): ts.Node | undefined {
        const { parent } = promise;
        if (isParenthesesOrTypeAssertion(parent)) return this.followPromise(parent);
        if (ts.isAwaitExpression(parent)) return this.followValue(parent);
        if (ts.isExpressionStatement(parent) || ts.isVoidExpression(parent)) return undefined;
        const call = parent.parent;
        const isThen = ts.isPropertyAccessExpression(parent) && parent.name.text === "then";
        if (!isThen || !ts.isCallExpression(call) || call.expression !== parent) return promise;
        const [callback] = call.arguments;
        if (callback && ts.isArrowFunction(callback)) {
            const [module] = callback.parameters;
            if (!module) return undefined;
            if (module.dotDotDotToken) return module;
            return this.followName(module.name);
        }
        return promise;
    }

    private followValue(value: ts.Node): ts.Node | undefined {
        if (this.objects.isKnownModule(value)) return undefined;
        const { parent } = value;
        if (isParenthesesOrTypeAssertion(parent)) return this.followValue(parent);
        if (ts.isExpressionStatement(parent) || ts.isTypeOfExpression(parent) || ts.isTypeQueryNode(parent))
            return undefined;
        if (ts.isPropertyAccessExpression(parent) && parent.expression === value)
            return this.checkName(parent.name.text, parent.name, parent);
        if (ts.isElementAccessExpression(parent) && parent.expression === value) {
            const name = parent.argumentExpression;
            if (ts.isStringLiteralLike(name)) return this.checkName(name.text, name, parent);
        }
        if (ts.isVariableDeclaration(parent) && parent.initializer === value) {
            const isExported = ts.getCombinedModifierFlags(parent) & ts.ModifierFlags.Export;
            if (!isExported) return this.followName(parent.name);
        }
        if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
            if (parent.left === value && ts.isIdentifier(value)) return undefined;
            const isStatement = ts.isExpressionStatement(parent.parent);
            if (isStatement && ts.isIdentifier(parent.left)) return this.followVariable(parent.left);
        }
        return value;
    }

    /** A variable or a pattern that gets the module. */
    private followName(name: ts.BindingName): ts.Node | undefined {
        if (ts.isIdentifier(name)) return this.followVariable(name);
        if (ts.isArrayBindingPattern(name)) return name;
        for (const element of name.elements) {
            const key = element.propertyName ?? element.name;
            const isFixed = ts.isIdentifier(key) || ts.isStringLiteralLike(key);
            if (element.dotDotDotToken || !isFixed) return element;
            if (this.objects.isNameChanged(key.text, key, this.loadedFrom)) return key;
            const use = this.canBeWholeModule(key.text) ? this.followName(element.name) : undefined;
            if (use) return use;
        }
        return undefined;
    }

    private followVariable(name: ts.Identifier): ts.Node | undefined {
        const symbol = this.checker.getSymbolAtLocation(name);
        if (!symbol) return name;
        if (this.followed.has(symbol)) return undefined;
        this.followed.add(symbol);
        let found: ts.Node | undefined;
        forEachDescendant(this.sourceFile, (node) => {
            if (found || !ts.isIdentifier(node) || node.text !== name.text) return;
            const { parent } = node;
            if (isDeclaredName(node)) return;
            let used = this.checker.getSymbolAtLocation(node);
            if (ts.isShorthandPropertyAssignment(parent)) used = this.checker.getShorthandAssignmentValueSymbol(parent);
            if (ts.isExportSpecifier(parent)) used = this.checker.getExportSpecifierLocalTargetSymbol(parent);
            if (used === symbol) found = this.followValue(node);
        });
        return found;
    }

    private checkName(name: string, nameNode: ts.Node, access: ts.Expression): ts.Node | undefined {
        if (this.objects.isNameChanged(name, nameNode, this.loadedFrom)) return nameNode;
        if (!this.canBeWholeModule(name)) return undefined;
        const { parent } = access;
        const isCalled = (ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === access;
        return isCalled ? undefined : this.followValue(access);
    }

    /** `import()` of a CommonJS module gives `module.exports` as `default`; `require()` gives it as it is. */
    private canBeWholeModule(name: string): boolean {
        return this.isImported && this.canBeCommonJs && (name === "default" || name === "module.exports");
    }

    /** A `require` that is passed on can load any module anywhere. */
    private checkRequire(name: ts.Identifier): ts.Node | undefined {
        const { parent } = name;
        if (ts.isCallExpression(parent) && parent.expression === name) return undefined;
        if ((parent as ts.NamedDeclaration).name === name && !ts.isShorthandPropertyAssignment(parent))
            return undefined;
        if (ts.isTypeOfExpression(parent) || ts.isTypeQueryNode(parent)) return undefined;
        if (isNameOfMember(name)) return undefined;
        if (!ts.isPropertyAccessExpression(parent)) return name;
        const member = parent.name.text;
        if (member === "main" && isCompared(parent)) return undefined;
        const isRemovedFromCache =
            member === "cache" &&
            ts.isElementAccessExpression(parent.parent) &&
            ts.isDeleteExpression(parent.parent.parent);
        return member === "resolve" || isRemovedFromCache ? undefined : parent;
    }

    /** `exports`, `module` and `this` of a CommonJS module; those of a module that does not change lead to others. */
    private checkOwnObject(node: ts.Node, isChanged: boolean): ts.Node | undefined {
        this.loadedFrom = [this.sourceFile.fileName];
        this.isImported = false;
        if (node.kind === ts.SyntaxKind.ThisKeyword && isChanged && isOfModule(node)) return this.followOwn(node);
        if (!ts.isIdentifier(node) || isNameOfMember(node) || this.isDeclaredHere(node)) return undefined;
        if (node.text === "arguments" && isChanged && isOfModule(node)) return node;
        if (node.text === "exports" && isChanged) return this.followOwn(node);
        if (node.text !== "module" || (node.parent as ts.NamedDeclaration).name === node || isCompared(node))
            return undefined;
        const { parent } = node;
        const member = ts.isPropertyAccessExpression(parent) && parent.expression === node && parent.name.text;
        if (member === "exports") return isChanged ? this.followOwn(parent) : undefined;
        const isHarmless = ["id", "filename", "loaded", "path", "paths", "hot", "require"].includes(member || "");
        const leadsToOthers = member === "children" || member === "parent";
        return !isHarmless && (isChanged || leadsToOthers) ? node : undefined;
    }

    private followOwn(object: ts.Node): ts.Node | undefined {
        const isDeclared = (object.parent as ts.NamedDeclaration).name === object;
        return isDeclared ? undefined : this.followValue(object);
    }

    private isDeclaredHere(name: ts.Identifier): boolean {
        const declarations = this.checker.getSymbolAtLocation(name)?.declarations ?? [];
        return declarations.some(
            (declaration) =>
                !declaration.getSourceFile().isDeclarationFile &&
                !(ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Ambient) &&
                !ts.isSourceFile(declaration),
        );
    }
}

function isCreateRequire({ expression }: ts.CallExpression): boolean {
    const name = ts.isPropertyAccessExpression(expression) ? expression.name : expression;
    return ts.isIdentifier(name) && name.text === "createRequire";
}

function isNameOfMember(node: ts.Identifier): boolean {
    const { parent } = node;
    if (ts.isPropertyAccessExpression(parent)) return parent.name === node;
    if (ts.isQualifiedName(parent)) return parent.right === node;
    if (ts.isShorthandPropertyAssignment(parent)) return false;
    return (ts.isObjectLiteralElement(parent) || ts.isClassElement(parent)) && parent.name === node;
}

/** `require.main === module` */
function isCompared(node: ts.Node): boolean {
    const { parent } = node;
    if (!ts.isBinaryExpression(parent)) return false;
    const { kind } = parent.operatorToken;
    return kind === ts.SyntaxKind.EqualsEqualsEqualsToken || kind === ts.SyntaxKind.ExclamationEqualsEqualsToken;
}

/** True for `this` and `arguments` outside every function that has its own. */
function isOfModule(node: ts.Node): boolean {
    return !ts.findAncestor(
        node.parent,
        (outer) => (ts.isFunctionLike(outer) && !ts.isArrowFunction(outer)) || ts.isClassLike(outer),
    );
}

/** The name of a declaration, which uses nothing; `{ name }` and `export { name }` use what has the name. */
function isDeclaredName(node: ts.Identifier): boolean {
    const { parent } = node;
    if (ts.isShorthandPropertyAssignment(parent) || ts.isExportSpecifier(parent)) return false;
    return (parent as ts.NamedDeclaration).name === node && !ts.isPropertyAccessExpression(parent);
}
