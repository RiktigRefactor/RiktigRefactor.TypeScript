import ts from "typescript";
import { commitMessage, enclosingPhrase, qualifiedName } from "./commitMessage.js";
import { locationOf, type NewPositionOrigin, type PositionMap, type TextEdit, toProtocolEdits } from "./edits.js";
import {
    checkIdentifierBindsTo,
    type ExtractedFunctionWording,
    type Extraction,
    ExtractionAnalysis,
    findAncestor,
    findNodeAt,
    memberSymbolFlags,
    type Parameter,
    Refusal,
    selectedRange,
    startsWhatNewConstructs,
    type SelectionRequest,
    typeAsUsed,
} from "./extractionAnalysis.js";
import { describeType, findMovedExpressionTypeChange, withSortedUnions } from "./movedCodeTypes.js";
import type { RefusalCode, Result } from "./protocol.js";
import { bugReportSuggestion, refuse } from "./results.js";
import { isClassFieldInitializerBoundary, isRuntimeFunction, runtimeProtocolNames } from "./semantics.js";
import { forEachDescendant, isValidIdentifierText } from "./syntax.js";
import { findSignatureChange, tailReturnTypeText } from "./tailReturn.js";
import {
    collectBoundOccurrences,
    describeDiagnostic,
    findBindingChanges,
    findNewDiagnostics,
    symbolKey,
    symbolsBoundBy,
    unchecked,
} from "./verification.js";
import type { Workspace } from "./workspace.js";

export interface ExtractMethodRequest extends SelectionRequest {
    /** The name of the new function. */
    newName: string;
}

export interface ExtractMethodOptions {
    /**
     * Skips every precondition, the write-back of assigned variables, and the verification.
     * Only the tests use it, to prove that edge cases can detect a wrong result.
     */
    naive?: boolean;
}

const newFunctionWording: ExtractedFunctionWording = {
    theFunction: "the new function",
    usesFunctionContext: (use) =>
        `The selection uses \`${use}\`, which belongs to the enclosing function; the new function would have its own.`,
};

export function extractMethod(
    workspace: Workspace,
    request: ExtractMethodRequest,
    options: ExtractMethodOptions = {},
): Result {
    const { fileName, start, end } = selectedRange(workspace, request);
    const program = workspace.createLanguageService().getProgram()!;
    const sourceFile = program.getSourceFile(fileName)!;
    const site = (node?: ts.Node) => {
        if (!node) return { fileName, start, end };
        return { fileName, start: node.getStart(sourceFile), end: node.end };
    };
    const naive = options.naive === true;

    let plan: MethodPlan;
    try {
        const analysis = new ExtractionAnalysis(program, sourceFile, start, end, naive, newFunctionWording);
        plan = new MethodPlanner(program, analysis, analysis.analyze(), request.newName).plan();
    } catch (error) {
        if (error instanceof Refusal)
            return refuse(workspace, error.code, error.message, site(error.node), error.suggestion);
        throw error;
    }
    if (naive) return successResult(workspace, fileName, start, end, request.newName, plan);

    const changedWorkspace = workspace.withChangedFiles(new Map([[fileName, plan.changedText]]));
    const changedProgram = changedWorkspace.createLanguageService().getProgram()!;

    const newDiagnostics = findNewDiagnostics(program, changedProgram, plan.positions);
    if (newDiagnostics.length > 0) {
        const isInSignature = newDiagnostics.some(
            (diagnostic) => diagnostic.file?.fileName === fileName && plan.isInSignature(diagnostic.start),
        );
        let code: RefusalCode = "would-introduce-errors";
        if (isInSignature) code = "type-not-nameable";
        return refuse(
            workspace,
            code,
            `The extracted code would not compile: ${newDiagnostics.map(describeDiagnostic).join("; ")}`,
            site(),
        );
    }

    const typeChange = plan.findTypeChange(changedProgram);
    if (typeChange) return refuse(workspace, typeChange.code, typeChange.message, site());

    const verificationProblem = plan.verify(program, changedProgram, workspace, changedWorkspace);
    if (verificationProblem) {
        return refuse(workspace, "internal-verification-failed", verificationProblem, site(), bugReportSuggestion);
    }
    return successResult(workspace, fileName, start, end, request.newName, plan);
}

function successResult(
    workspace: Workspace,
    fileName: string,
    start: number,
    end: number,
    newName: string,
    plan: MethodPlan,
): Result {
    const location = locationOf(workspace, fileName, start, end);
    const range = `${location.start.line}:${location.start.column}-${location.end.line}:${location.end.column}`;
    return {
        status: "success",
        workspaceRoot: workspace.root,
        edits: toProtocolEdits(workspace, plan.edits),
        warnings: [],
        commit: commitMessage(
            `Extract Method \`${plan.newFunctionName}\`${enclosingPhrase("from", plan.selected)}`,
            "Extract Method",
            `Refactor: extract-method typescript ${location.file}:${range} ${newName}`,
        ),
    };
}

interface TypeChange {
    code: RefusalCode;
    message: string;
}

interface MethodPlan {
    edits: TextEdit[];
    /** The new function's qualified name where it is declared. */
    newFunctionName: string;
    /** The first selected node, as it was before the edit. */
    selected: ts.Node;
    changedText: string;
    positions: MovedTextMap;
    /** True for a position, in the changed file, in the new function's parameters or return type. */
    isInSignature(newPosition: number | undefined): boolean;
    /** Every expression of the selection, and the call that replaces it, must keep its type. */
    findTypeChange(newProgram: ts.Program): TypeChange | undefined;
    verify(
        oldProgram: ts.Program,
        newProgram: ts.Program,
        oldWorkspace: Workspace,
        newWorkspace: Workspace,
    ): string | undefined;
}

/** A part of the changed file: text copied from the original, or new text, which may replace original text. */
type Piece = { oldStart: number; oldEnd: number } | { text: string; replaces?: { oldStart: number; oldEnd: number } };

interface PlacedPiece {
    newStart: number;
    newEnd: number;
    /** The original range a copied piece came from, or that a new piece replaces. */
    old?: { oldStart: number; oldEnd: number };
    isCopy: boolean;
}

/**
 * Maps offsets between the original file and the changed file, where the selection has moved into the new function.
 * An edit map can't: it only knows text that stays where it was.
 */
class MovedTextMap implements PositionMap {
    private readonly placed: PlacedPiece[] = [];
    readonly newLength: number;

    constructor(
        private readonly fileName: string,
        pieces: readonly Piece[],
    ) {
        let newStart = 0;
        for (const piece of pieces) {
            if ("text" in piece) {
                const newEnd = newStart + piece.text.length;
                this.placed.push({ newStart, newEnd, old: piece.replaces, isCopy: false });
                newStart = newEnd;
            } else if (piece.oldEnd > piece.oldStart) {
                const newEnd = newStart + piece.oldEnd - piece.oldStart;
                this.placed.push({ newStart, newEnd, old: piece, isCopy: true });
                newStart = newEnd;
            }
        }
        this.newLength = newStart;
    }

    oldToNew(fileName: string, oldPosition: number): number {
        if (fileName !== this.fileName) return oldPosition;
        let nextCopy: PlacedPiece | undefined;
        for (const piece of this.placed) {
            if (!piece.old) continue;
            if (oldPosition >= piece.old.oldStart && oldPosition < piece.old.oldEnd) {
                if (piece.isCopy) return piece.newStart + oldPosition - piece.old.oldStart;
                return piece.newStart;
            }
            const isNearer = !nextCopy || piece.old.oldStart < nextCopy.old!.oldStart;
            if (piece.isCopy && piece.old.oldStart > oldPosition && isNearer) nextCopy = piece;
        }
        return nextCopy?.newStart ?? this.newLength;
    }

    /** Maps the position just after a node, which may be where a copied piece ends. */
    oldEndToNew(oldEnd: number): number {
        const lastCharacter = oldEnd - 1;
        for (const piece of this.placed) {
            if (!piece.old || lastCharacter < piece.old.oldStart || lastCharacter >= piece.old.oldEnd) continue;
            if (piece.isCopy) return piece.newStart + oldEnd - piece.old.oldStart;
            return piece.newEnd;
        }
        return this.oldToNew(this.fileName, oldEnd);
    }

    newToOld(fileName: string, newPosition: number): NewPositionOrigin {
        if (fileName !== this.fileName) {
            return { oldPosition: newPosition, isInsertedText: false, isPureInsertion: false };
        }
        for (const piece of this.placed) {
            if (newPosition < piece.newStart || newPosition >= piece.newEnd) continue;
            if (piece.isCopy) {
                const oldPosition = piece.old!.oldStart + newPosition - piece.newStart;
                return { oldPosition, isInsertedText: false, isPureInsertion: false };
            }
            return { oldPosition: piece.old?.oldStart ?? 0, isInsertedText: true, isPureInsertion: true };
        }
        return { oldPosition: newPosition, isInsertedText: false, isPureInsertion: false };
    }
}

/** Builds text and remembers where named parts of it start. */
class MarkedText {
    text = "";
    private readonly marks = new Map<string, number>();

    add(text: string, mark?: string): this {
        if (mark !== undefined) this.marks.set(mark, this.text.length);
        this.text += text;
        return this;
    }

    offsetOf(mark: string): number {
        const offset = this.marks.get(mark);
        if (offset === undefined) throw new Error(`No mark ${mark}`);
        return offset;
    }
}

/** Where the new function is declared. */
interface Home {
    /** A `static #name` method of this class, or a function at the top level of the module. */
    classDeclaration?: ts.ClassDeclaration;
    /** The class, or the source file: where the names the new function uses are looked up. */
    scope: ts.Node;
    /** The class member, or the top-level statement, that the new function is declared after. */
    declaredAfter: ts.Node;
}

interface TypeParameter {
    symbol: ts.Symbol;
    name: string;
    text: string;
}

/**
 * Modifiers of an enclosing function that only act around its body, or on how it is reached,
 * so the moved code still runs inside its call. A modifier that isn't listed is refused.
 */
const modifiersThatKeepTheBody = new Set([
    ts.SyntaxKind.ExportKeyword,
    ts.SyntaxKind.DefaultKeyword,
    ts.SyntaxKind.AsyncKeyword,
    ts.SyntaxKind.PublicKeyword,
    ts.SyntaxKind.PrivateKeyword,
    ts.SyntaxKind.ProtectedKeyword,
    ts.SyntaxKind.StaticKeyword,
    ts.SyntaxKind.OverrideKeyword,
    ts.SyntaxKind.ReadonlyKeyword,
    ts.SyntaxKind.AccessorKeyword,
    ts.SyntaxKind.Decorator,
]);

const functionsWithABody = new Set([
    ts.SyntaxKind.FunctionDeclaration,
    ts.SyntaxKind.FunctionExpression,
    ts.SyntaxKind.ArrowFunction,
    ts.SyntaxKind.MethodDeclaration,
    ts.SyntaxKind.Constructor,
    ts.SyntaxKind.GetAccessor,
    ts.SyntaxKind.SetAccessor,
]);

/**
 * Names the module wrapper or the compiler's emitted code uses in a module's top-level scope:
 * the emitted code has no identifier in the source for the re-binding check to compare.
 */
const namesTheEmittedModuleUses = new Set([
    ...["exports", "require", "module", "define", "System", "global", "globalThis"],
    ...["Object", "Array", "Symbol", "Promise", "Reflect", "WeakMap", "WeakSet", "Map", "Set", "Function"],
    ...["Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "String", "Number", "Boolean", "Math"],
    ...["Iterator", "AsyncIterator", "SuppressedError", "DisposableStack", "AsyncDisposableStack", "BigInt", "Proxy"],
]);

const lookupMeanings = [ts.SymbolFlags.Value, ts.SymbolFlags.Type, ts.SymbolFlags.Namespace];

class MethodPlanner {
    private readonly checker: ts.TypeChecker;
    private readonly sourceFile: ts.SourceFile;
    private readonly text: string;
    private readonly start: number;
    private readonly end: number;
    private readonly naive: boolean;
    private readonly first: ts.Node;
    private readonly scopes = new Map<ts.Node, Map<ts.SymbolFlags, Map<string, ts.Symbol>>>();

    constructor(
        private readonly program: ts.Program,
        private readonly analysis: ExtractionAnalysis,
        private readonly extraction: Extraction,
        private readonly newName: string,
    ) {
        this.checker = analysis.checker;
        this.sourceFile = analysis.sourceFile;
        this.text = analysis.text;
        this.start = analysis.start;
        this.end = analysis.end;
        this.naive = analysis.naive;
        this.first = extraction.selectedNodes[0];
    }

    plan(): MethodPlan {
        const thisUses = this.findOwnThisUses();
        const usesThis = thisUses.length > 0;
        if (!this.naive) {
            this.checkFileIsTypeChecked();
            this.checkIsInFunctionBody();
            this.checkEnclosingFunctions();
            if (usesThis) {
                this.checkSelfIsUnused();
                this.checkThisIsInitialized();
            }
        }
        const innermostClass = findAncestor(this.first.parent, ts.isClassLike);
        let classToHoldIt: ts.ClassLikeDeclaration | undefined;
        if (usesThis || this.usesPrivateOrProtectedMember()) classToHoldIt = innermostClass;
        const home = this.findHome(classToHoldIt);
        if (!this.naive) this.checkNewName(home);

        const { selection, parameters } = this.extraction;
        const { tailReturn } = this.extraction;
        // Nothing runs after a selection that returns, so nothing is passed back.
        let outputs: Parameter[] = [];
        if (!this.naive && !tailReturn) outputs = parameters.filter((parameter) => parameter.isWrittenInSelection);
        if (outputs.length > 1 && outputs.some((output) => output.name === "__proto__")) {
            throw new Refusal(
                "runtime-protocol-name",
                "The selection assigns the variable `__proto__` and another one; they would be returned in an object literal, where compiled code can take `__proto__` for the object's prototype.",
            );
        }
        const typeParametersUsed = new Set<ts.Symbol>();
        this.checkNamesBindAtHome(home, typeParametersUsed);
        if (!this.naive) this.checkEmittedCodeBindsAtHome(home);

        const declaredParameters: { name: string; typeText: string }[] = [];
        if (usesThis) declaredParameters.push({ name: "self", typeText: this.selfTypeText(thisUses[0], home) });
        declaredParameters.push(...parameters);
        let returnTypeText: string;
        if (selection.kind === "expression") {
            returnTypeText = this.analysis.expressionReturnTypeText(selection.expression);
            this.checkTypeText(returnTypeText, home, typeParametersUsed);
        } else if (tailReturn) {
            returnTypeText = tailReturnTypeText(this.analysis, tailReturn, this.first);
            this.checkTypeText(returnTypeText, home, typeParametersUsed);
        } else if (outputs.length === 0) returnTypeText = "void";
        else if (outputs.length === 1) returnTypeText = outputs[0].typeText;
        else returnTypeText = `{ ${outputs.map((output) => `${output.name}: ${output.typeText}`).join("; ")} }`;
        for (const parameter of declaredParameters) this.checkTypeText(parameter.typeText, home, typeParametersUsed);
        const typeParameters = this.typeParametersToDeclare(typeParametersUsed, home);

        return this.buildPlan(home, thisUses, declaredParameters, outputs, returnTypeText, typeParameters);
    }

    /** The checks after the extraction rely on the compiler's errors, which `// @ts-nocheck` turns off for the file. */
    private checkFileIsTypeChecked() {
        if (/^\s*\/[/*]\s*@ts-nocheck\b/m.test(this.text)) {
            throw new Refusal(
                "file-not-type-checked",
                "The file has a `@ts-nocheck` comment, so the compiler would not report what the extraction breaks.",
            );
        }
    }

    private checkIsInFunctionBody() {
        let child = this.first;
        for (let current = child.parent; current; child = current, current = current.parent) {
            if (isRuntimeFunction(current)) {
                const isBody = (current as ts.FunctionLikeDeclaration).body === child;
                if (functionsWithABody.has(current.kind) && isBody) return;
                break;
            }
            if (isClassFieldInitializerBoundary(current) || ts.isParameter(current)) break;
        }
        throw new Refusal(
            "not-in-function-body",
            "The selection is not inside the body of a function, method, constructor or accessor.",
            undefined,
            "Select code inside a function body.",
        );
    }

    /** A modifier or a directive of an enclosing function could change how its body is compiled or run. */
    private checkEnclosingFunctions() {
        for (let current = this.first.parent; current; current = current.parent) {
            if (!isRuntimeFunction(current)) continue;
            const modifiers = ts.canHaveModifiers(current) || ts.canHaveDecorators(current) ? current.modifiers : [];
            for (const modifier of modifiers ?? []) {
                if (modifiersThatKeepTheBody.has(modifier.kind)) continue;
                throw new Refusal(
                    "enclosing-function-not-supported",
                    `An enclosing function has the modifier \`${modifier.getText(this.sourceFile)}\`, which this tool does not know to keep the moved code's behavior.`,
                    modifier,
                );
            }
            const body = (current as ts.FunctionLikeDeclaration).body;
            if (!body || !ts.isBlock(body)) continue;
            for (const statement of body.statements) {
                if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
                if (statement.expression.text === "use strict") continue;
                throw new Refusal(
                    "enclosing-function-not-supported",
                    `An enclosing function has the directive ${statement.expression.getText(this.sourceFile)}, which the new function would not be under.`,
                    statement,
                );
            }
        }
    }

    /**
     * The `this` expressions of the selection that mean the enclosing function's `this`:
     * those not inside a nested function or class member that has its own.
     */
    private findOwnThisUses(): ts.Node[] {
        const uses: ts.Node[] = [];
        const visit = (node: ts.Node, isOwn: boolean, isOwnWhereClassIsDefined: boolean) => {
            // A decorator runs where its class is defined, not inside the member it decorates.
            if (ts.isDecorator(node)) isOwn = isOwnWhereClassIsDefined;
            if (isOwn) {
                if (node.kind === ts.SyntaxKind.ThisKeyword) uses.push(node);
                const isThisInTypeQuery = ts.isIdentifier(node) && node.text === "this" && ts.isPartOfTypeNode(node);
                if ((ts.isThisTypeNode(node) || isThisInTypeQuery) && !this.naive) {
                    throw new Refusal(
                        "this-type",
                        "The selection uses `this` as a type, which the new function can't name.",
                        node,
                    );
                }
            }
            if (ts.isClassLike(node)) isOwnWhereClassIsDefined = isOwn;
            const hasItsOwnThis =
                (isRuntimeFunction(node) && !ts.isArrowFunction(node)) || isClassFieldInitializerBoundary(node);
            ts.forEachChild(node, (child) => {
                // A computed name is evaluated where the member is declared.
                const isEvaluatedOutside = child === (node as ts.NamedDeclaration).name || ts.isDecorator(child);
                visit(child, isOwn && (!hasItsOwnThis || isEvaluatedOutside), isOwnWhereClassIsDefined);
            });
        };
        for (const selected of this.extraction.selectedNodes) visit(selected, true, true);
        return uses;
    }

    /** The function or field initializer whose `this` the selection sees; undefined at the top level. */
    private thisContainer(): ts.Node | undefined {
        let child = this.first;
        for (let current = child.parent; current; child = current, current = current.parent) {
            const hasItsOwnThis =
                (isRuntimeFunction(current) && !ts.isArrowFunction(current)) ||
                isClassFieldInitializerBoundary(current);
            const isEvaluatedOutside = child === (current as ts.NamedDeclaration).name || ts.isDecorator(child);
            if (hasItsOwnThis && !isEvaluatedOutside) return current;
        }
        return undefined;
    }

    /** The new function's first parameter is `self`, so the moved code can't use that name for anything else. */
    private checkSelfIsUnused() {
        for (const selected of this.extraction.selectedNodes) {
            const check = (node: ts.Node) => {
                if (ts.isIdentifier(node) && node.text === "self") {
                    throw new Refusal(
                        "conflicting-declaration",
                        "The selection uses `this`, which the new function takes as a parameter named `self`, and it also uses the name `self`.",
                        node,
                    );
                }
                ts.forEachChild(node, check);
            };
            check(selected);
        }
    }

    /**
     * In a derived class's constructor, reading `this` before `super()` returns throws.
     * The call reads `this` every time, where the selection might have read it only sometimes.
     */
    private checkThisIsInitialized() {
        const container = this.thisContainer();
        if (!container || !ts.isConstructorDeclaration(container)) return;
        const isDerived = container.parent.heritageClauses?.some(
            (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword,
        );
        if (!isDerived) return;
        const statements = container.body?.statements ?? [];
        const holder = statements.find(
            (statement) => statement.getStart(this.sourceFile) <= this.start && statement.end > this.start,
        );
        const superCall = statements.find(
            (statement) =>
                ts.isExpressionStatement(statement) &&
                ts.isCallExpression(statement.expression) &&
                statement.expression.expression.kind === ts.SyntaxKind.SuperKeyword,
        );
        if (holder && superCall && superCall.end <= holder.getStart(this.sourceFile)) return;
        throw new Refusal(
            "this-may-be-uninitialized",
            "The selection uses `this` in a constructor, where it is not after a `super(...)` statement of the constructor's body; passing `this` to the new function could throw where the selection would not have read it.",
            container,
        );
    }

    private usesPrivateOrProtectedMember(): boolean {
        let found = false;
        const hidden = ts.ModifierFlags.Private | ts.ModifierFlags.Protected;
        const visit = (node: ts.Node) => {
            if (found) return;
            if (ts.isPrivateIdentifier(node)) found = true;
            else if (ts.isIdentifier(node)) {
                for (const symbol of symbolsBoundBy(this.checker, node)) {
                    for (const declaration of symbol.declarations ?? []) {
                        if (ts.getCombinedModifierFlags(declaration) & hidden) found = true;
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        for (const selected of this.extraction.selectedNodes) visit(selected);
        return found;
    }

    private findHome(classToHoldIt: ts.ClassLikeDeclaration | undefined): Home {
        if (classToHoldIt) {
            const member = findAncestor(this.first, (node) => node.parent === classToHoldIt);
            if (ts.isClassDeclaration(classToHoldIt) && classToHoldIt.name && member && ts.isClassElement(member)) {
                if (!this.naive) this.checkClassCanHoldIt(classToHoldIt, classToHoldIt.name);
                return { classDeclaration: classToHoldIt, scope: classToHoldIt, declaredAfter: member };
            }
            if (!this.naive) {
                throw new Refusal(
                    "class-not-supported",
                    "The selection uses `this` or a private or protected member, so the new function has to be a `static #` method of the class, but the class is a class expression or has no name.",
                    classToHoldIt,
                );
            }
        }
        if (!this.naive && !ts.isExternalModule(this.sourceFile)) {
            throw new Refusal("not-a-module", "The file is not a module, so the new function would become a global.");
        }
        const topLevelStatement = findAncestor(this.first, (node) => ts.isSourceFile(node.parent))!;
        return { scope: this.sourceFile, declaredAfter: topLevelStatement };
    }

    private checkClassCanHoldIt(classDeclaration: ts.ClassDeclaration, className: ts.Identifier) {
        const computedName = findAncestor(this.first, ts.isComputedPropertyName);
        if (computedName && computedName.parent.parent === classDeclaration) {
            throw new Refusal(
                "class-not-supported",
                `The selection is in a computed member name of \`${className.text}\`, which is evaluated before the class's name is bound, so the call could not name the class.`,
                computedName,
            );
        }
        const decorators = ts.getDecorators(classDeclaration);
        if (decorators && decorators.length > 0) {
            throw new Refusal(
                "class-not-supported",
                `The class \`${className.text}\` has a decorator, which can replace what its name means, so \`${className.text}.#${this.newName}\` might not find the new method.`,
                decorators[0],
            );
        }
        const target = this.program.getCompilerOptions().target;
        if (target !== undefined && target < ts.ScriptTarget.ES2015) {
            throw new Refusal(
                "class-not-supported",
                "The new function has to be a `static #` method, which the compiler options' target does not allow.",
                classDeclaration,
            );
        }
        const classSymbol = this.checker.getSymbolAtLocation(className);
        const found = this.lookup(this.first, className.text, ts.SymbolFlags.Value);
        if (!classSymbol || !found || !this.isSameSymbol(found, classSymbol)) {
            throw new Refusal(
                "class-not-supported",
                `At the selection, \`${className.text}\` does not mean the class, so the call can't name it.`,
                found?.declarations?.[0],
            );
        }
    }

    private checkNewName(home: Home) {
        const name = this.newName;
        const isKeyword = ts.identifierToKeywordKind(ts.factory.createIdentifier(name)) !== undefined;
        if (!isValidIdentifierText(name) || isKeyword || name === "eval" || name === "arguments") {
            throw new Refusal("invalid-identifier", `\`${name}\` is not a valid name for a function.`);
        }
        const isUsedByEmittedCode = namesTheEmittedModuleUses.has(name) || this.jsxFactoryNames().has(name);
        if (runtimeProtocolNames.has(name) || name.startsWith("__") || isUsedByEmittedCode) {
            throw new Refusal(
                "runtime-protocol-name",
                `\`${name}\` is a name that the runtime, the module system or the compiler's emitted code looks up by spelling.`,
            );
        }
        const spelling = home.classDeclaration ? `#${name}` : name;
        let used: ts.Node | undefined;
        forEachDescendant(this.sourceFile, (node) => {
            if (used) return;
            const isSameKind = home.classDeclaration ? ts.isPrivateIdentifier(node) : ts.isIdentifier(node);
            if (isSameKind && (node as ts.Identifier | ts.PrivateIdentifier).text === spelling) used = node;
        });
        if (used) {
            throw new Refusal(
                "conflicting-declaration",
                `The file already declares or uses the name \`${spelling}\`.`,
                used,
                "Choose a name the file does not use.",
            );
        }
        if (home.classDeclaration) return;
        for (const location of [this.sourceFile, this.first]) {
            for (const meaning of lookupMeanings) {
                const visible = this.lookup(location, name, meaning);
                if (!visible) continue;
                throw new Refusal(
                    "conflicting-declaration",
                    `A declaration named \`${name}\` is visible in the file, such as a global; the new function would hide it.`,
                    undefined,
                    "Choose a name that no visible declaration has.",
                );
            }
        }
    }

    /** The names that the code emitted for JSX looks up in the file's scope, when the file may hold JSX. */
    private jsxFactoryNames(): Set<string> {
        const names = new Set<string>();
        if (this.sourceFile.languageVariant !== ts.LanguageVariant.JSX) return names;
        const options = this.program.getCompilerOptions();
        const firstName = (entity: string) => entity.split(".")[0];
        names.add(options.reactNamespace ?? "React");
        if (options.jsxFactory) names.add(firstName(options.jsxFactory));
        if (options.jsxFragmentFactory) names.add(firstName(options.jsxFragmentFactory));
        for (const pragma of this.text.matchAll(/@jsx(?:Frag)?\s+([\w$.]+)/g)) names.add(firstName(pragma[1]));
        return names;
    }

    /** The innermost declaration of the name, with the meaning, that code at the location sees. */
    private lookup(location: ts.Node, name: string, meaning: ts.SymbolFlags): ts.Symbol | undefined {
        let tables = this.scopes.get(location);
        if (!tables) this.scopes.set(location, (tables = new Map()));
        let table = tables.get(meaning);
        if (!table) {
            table = new Map();
            tables.set(meaning, table);
            for (const symbol of this.checker.getSymbolsInScope(location, meaning | ts.SymbolFlags.Alias)) {
                if (!(this.flagsOf(symbol) & meaning)) continue;
                if (!table.has(symbol.name)) table.set(symbol.name, symbol);
            }
        }
        return table.get(name);
    }

    /** The symbol's flags, and for an import, those of what it imports. */
    private flagsOf(symbol: ts.Symbol): number {
        // An exported declaration's local symbol has only an export flag; the symbol it exports has the meaning.
        const flags = symbol.flags | this.checker.getExportSymbolOfSymbol(symbol).flags;
        if (!(flags & ts.SymbolFlags.Alias)) return flags;
        const target = this.checker.getAliasedSymbol(symbol);
        if (this.checker.isUnknownSymbol(target)) return flags | ts.SymbolFlags.Value | ts.SymbolFlags.Type;
        return flags | target.flags;
    }

    private isSameSymbol(one: ts.Symbol, other: ts.Symbol): boolean {
        if (one === other) return true;
        if (this.checker.getExportSymbolOfSymbol(one) === this.checker.getExportSymbolOfSymbol(other)) return true;
        const declaration = one.declarations?.[0];
        return declaration !== undefined && declaration === other.declarations?.[0];
    }

    private isDeclaredInSelection(symbol: ts.Symbol): boolean {
        const declarations = symbol.declarations ?? [];
        return declarations.length > 0 && declarations.every((declaration) => this.analysis.isInSelection(declaration));
    }

    /**
     * Every name the selection looks up in a scope, and that isn't passed in, must mean the same where the new function is.
     * Collects the type parameters of enclosing functions and classes that the selection mentions.
     */
    private checkNamesBindAtHome(home: Home, typeParametersUsed: Set<ts.Symbol>) {
        const passedIn = new Set(this.extraction.parameters.map((parameter) => parameter.symbol));
        const visit = (node: ts.Node) => {
            if (ts.isIdentifier(node) && isLookedUpInScope(node)) {
                for (const symbol of symbolsBoundBy(this.checker, node)) {
                    if (symbol.flags & (memberSymbolFlags | ts.SymbolFlags.EnumMember)) continue;
                    if (!symbol.declarations || symbol.declarations.length === 0) continue;
                    if (this.isDeclaredInSelection(symbol) || passedIn.has(symbol)) continue;
                    if (symbol.flags & ts.SymbolFlags.TypeParameter) typeParametersUsed.add(symbol);
                    else if (!this.naive) this.checkBindsAtHome(home, node, symbol);
                }
            }
            ts.forEachChild(node, visit);
        };
        for (const selected of this.extraction.selectedNodes) visit(selected);
    }

    /**
     * The code the compiler emits for the selection can use names that the source does not show, such as the
     * JSX factory, `require` or `exports`. A declaration around the selection that hides one would not be used
     * at the new place.
     */
    private checkEmittedCodeBindsAtHome(home: Home) {
        const passedIn = new Set(this.extraction.parameters.map((parameter) => parameter.symbol));
        for (const name of [...namesTheEmittedModuleUses, ...this.jsxFactoryNames()]) {
            const atSelection = this.lookup(this.first, name, ts.SymbolFlags.Value);
            if (!atSelection || this.isDeclaredInSelection(atSelection) || passedIn.has(atSelection)) continue;
            const atHome = this.lookup(home.scope, name, ts.SymbolFlags.Value);
            if (atHome && this.isSameSymbol(atHome, atSelection)) continue;
            throw new Refusal(
                "needs-enclosing-scope",
                `A declaration of \`${name}\` around the selection hides the one that the compiled code of the new function would use.`,
                atSelection.declarations?.[0],
            );
        }
    }

    private checkBindsAtHome(home: Home, use: ts.Identifier, symbol: ts.Symbol) {
        const flags = this.flagsOf(symbol);
        for (const meaning of lookupMeanings) {
            if (!(flags & meaning)) continue;
            const found = this.lookup(home.scope, use.text, meaning);
            if (found && this.isSameSymbol(found, symbol)) continue;
            throw new Refusal(
                "needs-enclosing-scope",
                `The selection uses \`${use.text}\`, which is declared where the new function could not use it.`,
                use,
                `Move the declaration of \`${use.text}\` to the top level of the module first, shrink the selection, or use extract-iife.`,
            );
        }
    }

    /**
     * Every name a type of the new function's signature mentions must mean the same where the function is declared.
     * Collects the type parameters of enclosing functions and classes that the type mentions.
     */
    private checkTypeText(typeText: string, home: Home, typeParametersUsed: Set<ts.Symbol>) {
        const parsed = ts.createSourceFile("type.ts", `type _ = () => ${typeText};`, ts.ScriptTarget.Latest, true);
        const declaredInTheType = new Set<string>();
        forEachDescendant(parsed, (node) => {
            if (ts.isTypeParameterDeclaration(node)) declaredInTheType.add(node.name.text);
        });
        forEachDescendant(parsed, (node) => {
            if (ts.isThisTypeNode(node) && !this.naive) {
                throw new Refusal(
                    "this-type",
                    `The type \`${typeText}\` uses \`this\` as a type, which the new function can't name.`,
                );
            }
            let entityName: ts.EntityName | undefined;
            let meaning = ts.SymbolFlags.Type;
            if (ts.isTypeReferenceNode(node)) entityName = node.typeName;
            else if (ts.isTypeQueryNode(node)) {
                entityName = node.exprName;
                meaning = ts.SymbolFlags.Value;
            }
            if (!entityName) return;
            while (ts.isQualifiedName(entityName)) {
                entityName = entityName.left;
                if (meaning === ts.SymbolFlags.Type) meaning = ts.SymbolFlags.Namespace;
            }
            const name = entityName.text;
            if (declaredInTheType.has(name)) return;
            const atSelection = this.lookup(this.first, name, meaning);
            if (atSelection && atSelection.flags & ts.SymbolFlags.TypeParameter) {
                typeParametersUsed.add(atSelection);
                return;
            }
            if (this.naive) return;
            const atHome = this.lookup(home.scope, name, meaning);
            if (atSelection && atHome && this.isSameSymbol(atSelection, atHome)) return;
            throw new Refusal(
                "type-not-nameable",
                `The new function's signature needs the type \`${typeText}\`, but \`${name}\` does not mean the same where the function would be declared.`,
                atSelection?.declarations?.[0],
            );
        });
    }

    /** The type parameters the new function declares: those used, and those their constraints use, outermost first. */
    private typeParametersToDeclare(used: Set<ts.Symbol>, home: Home): TypeParameter[] {
        const declarations = new Map<ts.Symbol, ts.TypeParameterDeclaration>();
        const pending = [...used];
        for (let symbol = pending.pop(); symbol; symbol = pending.pop()) {
            if (declarations.has(symbol)) continue;
            const declaration = symbol.declarations?.[0];
            if (!declaration || !ts.isTypeParameterDeclaration(declaration) || symbol.declarations?.length !== 1) {
                throw new Refusal(
                    "type-not-nameable",
                    `The type parameter \`${symbol.name}\` can't be declared on the new function.`,
                    declaration,
                );
            }
            declarations.set(symbol, declaration);
            if (!declaration.constraint) continue;
            const visit = (node: ts.Node) => {
                if (ts.isThisTypeNode(node) && !this.naive) {
                    throw new Refusal(
                        "this-type",
                        `The constraint of \`${symbol.name}\` uses \`this\` as a type, which the new function can't name.`,
                        node,
                    );
                }
                if (ts.isIdentifier(node) && isLookedUpInScope(node)) {
                    for (const mentioned of symbolsBoundBy(this.checker, node)) {
                        if (mentioned.flags & (memberSymbolFlags | ts.SymbolFlags.EnumMember)) continue;
                        if (!mentioned.declarations || mentioned.declarations.length === 0) continue;
                        const isDeclaredInTheConstraint = mentioned.declarations.every(
                            (inner) =>
                                inner.pos >= declaration.constraint!.pos && inner.end <= declaration.constraint!.end,
                        );
                        if (isDeclaredInTheConstraint) continue;
                        if (mentioned.flags & ts.SymbolFlags.TypeParameter) pending.push(mentioned);
                        else if (!this.naive) this.checkBindsAtHome(home, node, mentioned);
                    }
                }
                ts.forEachChild(node, visit);
            };
            visit(declaration.constraint);
        }
        const ordered = [...declarations].sort(([, one], [, other]) => one.pos - other.pos);
        const names = new Set<string>();
        return ordered.map(([symbol, declaration]) => {
            const name = declaration.name.text;
            if (names.has(name) && !this.naive) {
                throw new Refusal(
                    "type-not-nameable",
                    `Two type parameters named \`${name}\` are used, and the new function can declare only one.`,
                    declaration,
                );
            }
            names.add(name);
            let text = name;
            if (declaration.constraint) text += ` extends ${declaration.constraint.getText(this.sourceFile)}`;
            return { symbol, name, text };
        });
    }

    /** The type of the `self` parameter: the type `this` has in the selection. */
    private selfTypeText(thisUse: ts.Node, home: Home): string {
        const typeText = this.analysis.typeText(this.checker.getTypeAtLocation(thisUse), thisUse);
        if (typeText !== "this") return typeText;
        const classDeclaration = home.classDeclaration;
        if (!classDeclaration || this.thisContainer()?.parent !== classDeclaration) {
            if (this.naive) return "any";
            throw new Refusal(
                "this-type",
                "The type of `this` in the selection can only be written as `this`, which the new function can't name.",
                thisUse,
            );
        }
        const typeParameterNames = (classDeclaration.typeParameters ?? []).map((parameter) => parameter.name.text);
        let typeArguments = "";
        if (typeParameterNames.length > 0) typeArguments = `<${typeParameterNames.join(", ")}>`;
        return `${classDeclaration.name!.text}${typeArguments}`;
    }

    private buildPlan(
        home: Home,
        thisUses: readonly ts.Node[],
        declaredParameters: readonly { name: string; typeText: string }[],
        outputs: readonly Parameter[],
        returnTypeText: string,
        typeParameters: readonly TypeParameter[],
    ): MethodPlan {
        const { selection, parameters } = this.extraction;
        const { sourceFile, text, start, end, checker, newName } = this;
        const fileName = sourceFile.fileName;
        const usesThis = thisUses.length > 0;
        const selfCount = declaredParameters.length - parameters.length;
        const classDeclaration = home.classDeclaration;
        let newline = "\n";
        if (text.includes("\r\n")) newline = "\r\n";
        const indentation = this.analysis.lineIndentation(home.declaredAfter.getStart(sourceFile));
        const bodyIndentation = indentation + this.indentationUnit();
        const insertAt = this.endWithCommentsOnItsLine(home.declaredAfter);

        const call = new MarkedText();
        // `return` or `typeof` can touch a selection that starts with a parenthesis; it must not touch the call's name.
        if (!this.naive && /[\w$]/.test(text.charAt(start - 1))) call.add(" ");
        const isNewCallee =
            !this.naive && selection.kind === "expression" && startsWhatNewConstructs(selection.expression);
        if (isNewCallee) call.add("(");
        if (outputs.length === 1) call.add(outputs[0].name, "output:0").add(" = ");
        if (outputs.length > 1) {
            // Object destructuring, unlike array destructuring, doesn't run the iterator protocol.
            if (this.analysis.startsStatementAfterUnterminatedLine(this.first)) call.add(";");
            call.add("({ ");
            outputs.forEach((output, index) => {
                if (index > 0) call.add(", ");
                call.add(output.name, `output:${index}`);
            });
            call.add(" } = ");
        }
        const { tailReturn } = this.extraction;
        if (tailReturn && !tailReturn.isBareCall) call.add("return ");
        call.add("", "call");
        if (classDeclaration) call.add(classDeclaration.name!.text, "className").add(".").add(`#${newName}`, "callee");
        else call.add(newName, "callee");
        if (typeParameters.length > 0) call.add(`<${typeParameters.map((parameter) => parameter.name).join(", ")}>`);
        call.add("(");
        const argumentNames = parameters.map((parameter) => parameter.name);
        if (usesThis) argumentNames.unshift("this");
        argumentNames.forEach((name, index) => {
            if (index > 0) call.add(", ");
            call.add(name, `argument:${index}`);
        });
        call.add(")").add("", "callEnd");
        if (outputs.length > 1) call.add(")");
        const lastSelected = this.extraction.selectedNodes[this.extraction.selectedNodes.length - 1];
        const isContinuedByTheNextToken =
            !this.naive && this.analysis.nextTokenWouldContinueACallThatEndsTheStatement(lastSelected);
        const endsWithItsOwnSemicolon =
            selection.kind === "statements" && !this.lastStatementReliesOnSemicolonInsertion();
        if (endsWithItsOwnSemicolon) call.add(";");
        if (isNewCallee) call.add(")");
        if (!endsWithItsOwnSemicolon && isContinuedByTheNextToken) call.add(";");

        const header = new MarkedText();
        header.add(newline + newline + indentation);
        if (classDeclaration) header.add("static ").add(`#${newName}`, "name");
        else header.add("function ").add(newName, "name");
        if (typeParameters.length > 0) {
            header.add("<");
            typeParameters.forEach((parameter, index) => {
                if (index > 0) header.add(", ");
                header.add(parameter.text, `typeParameter:${index}`);
            });
            header.add(">");
        }
        header.add("(");
        declaredParameters.forEach((parameter, index) => {
            if (index > 0) header.add(", ");
            header.add(`${parameter.name}: ${parameter.typeText}`, `parameter:${index}`);
        });
        header
            .add(`): ${returnTypeText}`)
            .add(" {", "signatureEnd")
            .add(newline + bodyIndentation);
        if (selection.kind === "expression") header.add("return ");

        const functionStart = start + call.text.length + (insertAt - end);
        const bodyStart = functionStart + header.text.length;
        const replacements = this.replacementsInTheBody(thisUses, bodyIndentation);
        const bodyPieces: Piece[] = [];
        const selfPositions: number[] = [];
        let body = "";
        let copiedUpTo = start;
        for (const replacement of replacements) {
            bodyPieces.push({ oldStart: copiedUpTo, oldEnd: replacement.oldStart });
            body += text.slice(copiedUpTo, replacement.oldStart);
            if (replacement.text === "self") selfPositions.push(bodyStart + body.length);
            bodyPieces.push({ text: replacement.text, replaces: replacement });
            body += replacement.text;
            copiedUpTo = replacement.oldEnd;
        }
        bodyPieces.push({ oldStart: copiedUpTo, oldEnd: end });
        body += text.slice(copiedUpTo, end);

        let footer = "";
        if (selection.kind === "expression") footer += ";";
        const returned = outputs.map((output) => output.name).join(", ");
        if (outputs.length === 1) footer += `${newline}${bodyIndentation}return ${returned};`;
        if (outputs.length > 1) footer += `${newline}${bodyIndentation}return { ${returned} };`;
        footer += `${newline}${indentation}}`;

        const functionText = header.text + body + footer;
        const edits: TextEdit[] = [
            { fileName, start, end, newText: call.text },
            { fileName, start: insertAt, end: insertAt, newText: functionText },
        ];
        const changedText =
            text.slice(0, start) + call.text + text.slice(end, insertAt) + functionText + text.slice(insertAt);
        const positions = new MovedTextMap(fileName, [
            { oldStart: 0, oldEnd: start },
            { text: call.text },
            { oldStart: end, oldEnd: insertAt },
            { text: header.text },
            ...bodyPieces,
            { text: footer },
            { oldStart: insertAt, oldEnd: text.length },
        ]);

        const selectedNodes = this.extraction.selectedNodes;
        const classSymbol = classDeclaration && checker.getSymbolAtLocation(classDeclaration.name!);
        const callPosition = (mark: string) => start + call.offsetOf(mark);
        const functionPosition = (mark: string) => functionStart + header.offsetOf(mark);

        let newFunctionName: string = newName;
        if (classDeclaration) newFunctionName = `${qualifiedName(classDeclaration)}.#${newName}`;

        return {
            edits,
            newFunctionName,
            selected: this.first,
            changedText,
            positions,
            isInSignature(newPosition) {
                if (newPosition === undefined) return false;
                return newPosition >= functionPosition("name") && newPosition < functionPosition("signatureEnd");
            },
            findTypeChange(newProgram) {
                const newChecker = newProgram.getTypeChecker();
                const newSourceFile = newProgram.getSourceFile(fileName)!;
                if (tailReturn) {
                    const declaration = tailReturn.enclosingFunction;
                    const message = findSignatureChange(
                        { checker, declaration },
                        {
                            checker: newChecker,
                            sourceFile: newSourceFile,
                            start: positions.oldToNew(fileName, declaration.getStart(sourceFile)),
                            end: positions.oldEndToNew(declaration.end),
                        },
                    );
                    if (message) return { code: "type-would-change", message };
                }
                const difference = findMovedExpressionTypeChange(
                    { checker, sourceFile, selectedNodes },
                    { checker: newChecker, sourceFile: newSourceFile, bodyStart, bodyEnd: bodyStart + body.length },
                    (node) => positions.oldToNew(fileName, node.getStart(sourceFile)),
                    (node) => positions.oldEndToNew(node.end),
                    tailReturn && withSortedUnions,
                );
                let change: TypeChange | undefined;
                if (difference && !difference.newType) {
                    change = {
                        code: "internal-verification-failed",
                        message: `The moved expression \`${difference.expression}\` was not found in the new function.`,
                    };
                } else if (difference) {
                    const { expression, oldType, newType } = difference;
                    let code: RefusalCode = "type-would-change";
                    if (usesThis && /\bthis\b/.test(oldType)) code = "this-type";
                    change = {
                        code,
                        message: `\`${expression}\` has type \`${oldType}\`, but in the new function it would have type \`${newType}\`.`,
                    };
                }
                if (change || selection.kind !== "expression") return change;

                const oldType = describeType(checker, typeAsUsed(checker, selection.expression));
                const newCall = findNodeAt(newSourceFile, callPosition("call"), callPosition("callEnd"));
                if (!newCall) {
                    return {
                        code: "internal-verification-failed",
                        message: "The call that replaces the expression was not found.",
                    };
                }
                const newType = describeType(newChecker, newChecker.getTypeAtLocation(newCall));
                if (oldType === newType) return undefined;
                let code: RefusalCode = "type-would-change";
                if (usesThis && /\bthis\b/.test(oldType)) code = "this-type";
                return {
                    code,
                    message: `The expression has type \`${oldType}\`, but the call that replaces it would have type \`${newType}\`.`,
                };
            },
            verify(oldProgram, newProgram, oldWorkspace, newWorkspace) {
                const newChecker = newProgram.getTypeChecker();
                const newSourceFile = newProgram.getSourceFile(fileName)!;
                const newKeyOf = (symbol: ts.Symbol) => symbolKey(symbol, (_, position) => position);
                const mappedKeyOf = (symbol: ts.Symbol) =>
                    symbolKey(symbol, (file, position) => positions.oldToNew(file, position));
                const nameAt = (position: number): ts.Identifier | ts.PrivateIdentifier | undefined => {
                    let found: ts.Identifier | ts.PrivateIdentifier | undefined;
                    forEachDescendant(newSourceFile, (node) => {
                        const isName = ts.isIdentifier(node) || ts.isPrivateIdentifier(node);
                        if (isName && node.getStart(newSourceFile) === position) found = node;
                    });
                    return found;
                };

                const newParameterKeys = new Map<ts.Symbol, string>();
                parameters.forEach((parameter, index) => {
                    const position = functionPosition(`parameter:${index + selfCount}`);
                    newParameterKeys.set(parameter.symbol, `${fileName}#${position}#1`);
                });
                typeParameters.forEach((parameter, index) => {
                    const position = functionPosition(`typeParameter:${index}`);
                    newParameterKeys.set(parameter.symbol, `${fileName}#${position}#2`);
                });
                const changes = findBindingChanges(
                    collectBoundOccurrences(oldProgram, oldWorkspace),
                    newProgram,
                    newWorkspace,
                    positions,
                    (occurrence, symbol) => {
                        if (symbol.flags & memberSymbolFlags) return unchecked;
                        if (occurrence.fileName !== fileName) return undefined;
                        if (occurrence.position < start || occurrence.position >= end) return undefined;
                        return newParameterKeys.get(symbol);
                    },
                );
                if (changes.length > 0) {
                    const change = changes[0];
                    return `After extracting, \`${change.name}\` would bind to a different declaration (expected ${change.expected}, found ${change.actual.join(", ") || "nothing"}).`;
                }

                const callee = nameAt(callPosition("callee"));
                const newFunction = callee && newChecker.getSymbolAtLocation(callee);
                const declarations = newFunction?.declarations ?? [];
                const declaredName = declarations.length === 1 && ts.getNameOfDeclaration(declarations[0]);
                if (!declaredName || declaredName.getStart(newSourceFile) !== functionPosition("name")) {
                    return "The call would not reach the new function.";
                }
                for (const occurrence of collectBoundOccurrences(newProgram, newWorkspace)) {
                    if (!occurrence.symbols.includes(newFunction!)) continue;
                    const isTheCallOrTheDeclaration =
                        occurrence.fileName === fileName &&
                        (occurrence.position === callPosition("callee") ||
                            occurrence.position === functionPosition("name"));
                    if (!isTheCallOrTheDeclaration)
                        return `An existing \`${occurrence.name}\` would bind to the new function.`;
                }
                if (classSymbol) {
                    const className = nameAt(callPosition("className"));
                    const found = className && newChecker.getSymbolAtLocation(className);
                    if (!found || newKeyOf(found) !== mappedKeyOf(classSymbol)) {
                        return "The class name in the call would not refer to the class.";
                    }
                }
                for (const [index, parameter] of parameters.entries()) {
                    const position = callPosition(`argument:${index + selfCount}`);
                    const problem = checkIdentifierBindsTo(newChecker, newSourceFile, position, parameter, positions);
                    if (problem) return problem;
                }
                for (const [index, output] of outputs.entries()) {
                    const target = nameAt(callPosition(`output:${index}`));
                    const bound = target ? symbolsBoundBy(newChecker, target).map(newKeyOf) : [];
                    if (!bound.includes(mappedKeyOf(output.symbol))) {
                        return `The result would not be assigned to the original \`${output.name}\`.`;
                    }
                }
                for (const position of selfPositions) {
                    const self = nameAt(position);
                    const declaration = self && newChecker.getSymbolAtLocation(self)?.valueDeclaration;
                    if (declaration?.getStart(newSourceFile) !== functionPosition("parameter:0")) {
                        return "A `self` in the new function would not refer to its first parameter.";
                    }
                }
                return undefined;
            },
        };
    }

    /**
     * A last statement that is an expression without a semicolon ends where the call will end,
     * so whatever ended it will end the call too. Any other statement might end without one because it ends with a block.
     */
    private lastStatementReliesOnSemicolonInsertion(): boolean {
        const last = this.extraction.selectedNodes[this.extraction.selectedNodes.length - 1];
        return ts.isExpressionStatement(last) && this.text[this.end - 1] !== ";";
    }

    /** The indentation of the selection's lines becomes the new body's, and each `this` becomes `self`. */
    private replacementsInTheBody(thisUses: readonly ts.Node[], bodyIndentation: string) {
        const replacements: { oldStart: number; oldEnd: number; text: string }[] = [];
        const selectionIndentation = this.analysis.lineIndentation(this.start);
        for (const lineStart of this.analysis.indentableLineStarts()) {
            let shared = 0;
            while (
                shared < selectionIndentation.length &&
                this.text[lineStart + shared] === selectionIndentation[shared]
            )
                shared++;
            replacements.push({ oldStart: lineStart, oldEnd: lineStart + shared, text: bodyIndentation });
        }
        for (const use of thisUses) {
            replacements.push({ oldStart: use.getStart(this.sourceFile), oldEnd: use.end, text: "self" });
        }
        return replacements.sort((one, other) => one.oldStart - other.oldStart);
    }

    /** One level of indentation: what the first statement of a block around the selection has more than its block. */
    private indentationUnit(): string {
        for (let current: ts.Node | undefined = this.first.parent; current; current = current.parent) {
            if (!ts.isBlock(current) || current.statements.length === 0) continue;
            const outer = this.analysis.lineIndentation(current.getStart(this.sourceFile));
            const inner = this.analysis.lineIndentation(current.statements[0].getStart(this.sourceFile));
            if (inner.length > outer.length && inner.startsWith(outer)) return inner.slice(outer.length);
        }
        if (this.analysis.lineIndentation(this.start).includes("\t")) return "\t";
        return "    ";
    }

    private endWithCommentsOnItsLine(node: ts.Node): number {
        const comments = ts.getTrailingCommentRanges(this.text, node.end);
        if (!comments || comments.length === 0) return node.end;
        return comments[comments.length - 1].end;
    }
}

/** False for a name that is declared here, or looked up as a member of something. */
function isLookedUpInScope(identifier: ts.Identifier): boolean {
    const parent = identifier.parent;
    if (ts.isShorthandPropertyAssignment(parent)) return true;
    if (ts.isBindingElement(parent)) return parent.initializer === identifier;
    if ((parent as ts.NamedDeclaration).name === identifier) return false;
    if (ts.isQualifiedName(parent) && parent.right === identifier) return false;
    if (ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) return false;
    if (ts.isMetaProperty(parent) || ts.isImportTypeNode(parent)) return false;
    if (ts.isTypePredicateNode(parent) && parent.parameterName === identifier) return false;
    return true;
}
