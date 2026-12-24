import ts from "typescript";
import { offsetOf } from "./edits.js";
import { type Analysis, Refusal } from "./methodSupport.js";
import { canLoad } from "./moduleGraph.js";
import type { Position } from "./protocol.js";
import {
    enclosingRuntimeFunction,
    findArgumentsThatCanChange,
    isAssignmentTarget,
    isAssignmentOperator,
    isRuntimeFunction,
    skipParenthesesDownward,
    skipParenthesesUpward,
} from "./semantics.js";
import { forEachDescendant, isReservedWord } from "./syntax.js";
import { RequestError, type Workspace } from "./workspace.js";

export interface RangeRequest {
    file: string;
    start: Position;
    end: Position;
}

export function offsetsOfRange(workspace: Workspace, request: RangeRequest) {
    const fileName = workspace.absolutePath(request.file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new RequestError(`The file ${request.file} is not part of the workspace.`);
    const start = offsetOf(text, request.start);
    const end = offsetOf(text, request.end);
    if (start === undefined || end === undefined) throw new RequestError(`The range is outside ${request.file}.`);
    return { fileName, text, start, end };
}

/** The outermost expression that spans exactly the range, ignoring surrounding whitespace. */
export function expressionSpanning(
    analysis: Analysis,
    fileName: string,
    text: string,
    start: number,
    end: number,
): ts.Expression | undefined {
    const sourceFile = analysis.program.getSourceFile(fileName);
    if (!sourceFile) throw new RequestError(`The file ${fileName} is not part of the workspace.`);
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    let found: ts.Expression | undefined;
    const visit = (node: ts.Node) => {
        if (found || node.end < end || node.getStart(sourceFile) > start) return;
        if (node.getStart(sourceFile) === start && node.end === end && ts.isExpression(node)) {
            found = node;
            return;
        }
        ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    return found;
}

export function isReservedOrInvalidName(name: string): boolean {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) return true;
    return isReservedWord(name);
}

export function lineIndentation(text: string, position: number): string {
    const lineBegin = text.lastIndexOf("\n", position - 1) + 1;
    return /^[ \t]*/.exec(text.slice(lineBegin, position))![0];
}

export function newlineOf(text: string): string {
    return text.includes("\r\n") ? "\r\n" : "\n";
}

const writeCache = new WeakMap<ts.TypeChecker, Map<ts.Symbol, boolean>>();

/** True when no code in the workspace assigns the variable after its declaration; a const is never written. */
export function isNeverWritten(analysis: Analysis, workspace: Workspace, symbol: ts.Symbol): boolean {
    const checker = analysis.checker;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    let cache = writeCache.get(checker);
    if (!cache) writeCache.set(checker, (cache = new Map()));
    const cached = cache.get(symbol);
    if (cached !== undefined) return cached;
    const result = computeNeverWritten(analysis, workspace, symbol);
    cache.set(symbol, result);
    return result;
}

function computeNeverWritten(analysis: Analysis, workspace: Workspace, symbol: ts.Symbol): boolean {
    const declarations = symbol.declarations ?? [];
    if (declarations.length === 0) return false;
    for (const declaration of declarations) {
        if (!workspace.files.has(declaration.getSourceFile().fileName)) return false;
        if (declaration.getSourceFile().isDeclarationFile) return false;
    }
    if (
        declarations.every(
            (declaration) =>
                (ts.isVariableDeclaration(declaration) || ts.isBindingElement(declaration)) &&
                (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) !== 0,
        )
    ) {
        return true;
    }
    if (
        !declarations.every(
            (declaration) =>
                ts.isVariableDeclaration(declaration) ||
                ts.isParameter(declaration) ||
                ts.isBindingElement(declaration) ||
                ts.isFunctionDeclaration(declaration) ||
                ts.isClassDeclaration(declaration),
        )
    ) {
        return false;
    }
    if (declarations.some(isVarThatItsDeclarationAssigns)) return false;
    if (findArgumentsThatCanChange(analysis.checker, symbol)) return false;
    for (const fileName of workspace.files.keys()) {
        const sourceFile = analysis.program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let written = false;
        forEachDescendant(sourceFile, (node) => {
            if (written || !ts.isIdentifier(node) || node.text !== symbol.name) return;
            let target = analysis.checker.getSymbolAtLocation(node);
            if (target && target.flags & ts.SymbolFlags.Alias) target = analysis.checker.getAliasedSymbol(target);
            if (target !== symbol) return;
            const parent = node.parent;
            const isDeclarationName =
                (parent as ts.NamedDeclaration).name === node && (declarations as ts.Node[]).includes(parent);
            if (!isDeclarationName && isAssignmentTarget(node)) written = true;
            if (ts.isShorthandPropertyAssignment(parent) && isAssignmentTarget(parent)) written = true;
        });
        if (written) return false;
    }
    return true;
}

/** A `var` exists before its declaration runs, and in a loop it keeps its value until the declaration assigns it again. */
function isVarThatItsDeclarationAssigns(declaration: ts.Declaration): boolean {
    const variable = ts.findAncestor(declaration, ts.isVariableDeclaration);
    if (!variable || (ts.getCombinedNodeFlags(variable) & ts.NodeFlags.BlockScoped) !== 0) return false;
    if (ts.findAncestor(declaration, ts.isFunctionLike) !== ts.findAncestor(variable, ts.isFunctionLike)) return false;
    const holder = variable.parent.parent;
    return variable.initializer !== undefined || ts.isForInStatement(holder) || ts.isForOfStatement(holder);
}

/** A let, const, or class read throws before it is initialized, so the read must come after it in the same function. */
function isSurelyInitialized(analysis: Analysis, workspace: Workspace, read: ts.Node, symbol: ts.Symbol): boolean {
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = analysis.checker.getAliasedSymbol(symbol);
    for (const declaration of symbol.declarations ?? []) {
        const isAmbient =
            declaration.getSourceFile().isDeclarationFile ||
            (ts.getCombinedModifierFlags(declaration as ts.Declaration) & ts.ModifierFlags.Ambient) !== 0;
        if (isAmbient) return false;
        const isBlockScoped =
            ts.isClassDeclaration(declaration) ||
            ((ts.isVariableDeclaration(declaration) || ts.isBindingElement(declaration)) &&
                (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.BlockScoped) !== 0);
        if (!isBlockScoped) continue;
        const declaringFile = declaration.getSourceFile().fileName;
        const readingFile = read.getSourceFile().fileName;
        if (declaringFile !== readingFile) {
            if (canLoad(analysis.program, workspace, declaringFile, readingFile)) return false;
            continue;
        }
        if (
            declaration.end > read.getStart() ||
            enclosingRuntimeFunction(declaration) !== enclosingRuntimeFunction(read) ||
            isInAnotherSwitchClause(declaration, read)
        ) {
            return false;
        }
    }
    return true;
}

/** The clauses of a `switch` share one scope, but a jump to a clause skips the declarations of the clauses before it. */
function isInAnotherSwitchClause(declaration: ts.Declaration, read: ts.Node): boolean {
    const block = ts.findAncestor(
        declaration,
        (node) => ts.isBlock(node) || ts.isCaseOrDefaultClause(node) || isRuntimeFunction(node),
    );
    if (!block || !ts.isCaseOrDefaultClause(block)) return false;
    return !ts.findAncestor(read, (node) => node === block);
}

/**
 * The compiled code of a CommonJS module reads an exported or imported variable as a property of `exports`,
 * which gives undefined, where a local variable would throw, until the declaration runs.
 */
function mayBeReadFromExports(symbol: ts.Symbol): boolean {
    if (symbol.flags & ts.SymbolFlags.Alias) return true;
    return (symbol.declarations ?? []).some(
        (declaration) =>
            (ts.isVariableDeclaration(declaration) || ts.isBindingElement(declaration)) &&
            (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Export) !== 0,
    );
}

const primitiveFlags =
    ts.TypeFlags.NumberLike |
    ts.TypeFlags.StringLike |
    ts.TypeFlags.BooleanLike |
    ts.TypeFlags.Null |
    ts.TypeFlags.Undefined;

function hasOnlyPrimitiveTypes(analysis: Analysis, workspace: Workspace, expression: ts.Expression): boolean {
    return (
        isPrimitive(analysis.checker.getTypeAtLocation(expression)) &&
        !hasObjectAssertedToBePrimitive(analysis.program, workspace)
    );
}

function isPrimitive(type: ts.Type): boolean {
    const parts = type.isUnion() ? type.types : [type];
    return parts.every((part) => (part.flags & primitiveFlags) !== 0 && (part.flags & ts.TypeFlags.BigIntLike) === 0);
}

const objectAssertedToBePrimitiveCache = new WeakMap<ts.Program, boolean>();

/**
 * True when the workspace asserts somewhere that an object is a number, string or boolean, as in
 * `{ valueOf() { ... } } as unknown as number`. It can reach any variable of that type, and arithmetic then runs its code.
 */
function hasObjectAssertedToBePrimitive(program: ts.Program, workspace: Workspace): boolean {
    const cached = objectAssertedToBePrimitiveCache.get(program);
    if (cached !== undefined) return cached;
    const checker = program.getTypeChecker();
    let found = false;
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        forEachDescendant(sourceFile, (node) => {
            if (found || !(ts.isAsExpression(node) || ts.isTypeAssertionExpression(node))) return;
            if (!isPrimitive(checker.getTypeAtLocation(node))) return;
            const asserted = checker.getTypeAtLocation(skipParenthesesDownward(node));
            const parts = asserted.isUnion() ? asserted.types : [asserted];
            found = parts.some((part) => (part.flags & ts.TypeFlags.Object) !== 0);
        });
    }
    objectAssertedToBePrimitiveCache.set(program, found);
    return found;
}

/**
 * True when evaluating the node has no observable effect, can't throw, and gives the same value whatever else runs:
 * a literal, a read of a variable nothing assigns, or arithmetic on such reads of numbers, strings, and booleans.
 */
export function isStable(analysis: Analysis, workspace: Workspace, node: ts.Node, checkInitialization = true): boolean {
    const stable = (child: ts.Node) => isStable(analysis, workspace, child, checkInitialization);
    if (ts.isParenthesizedExpression(node)) return stable(node.expression);
    if (
        ts.isNumericLiteral(node) ||
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        node.kind === ts.SyntaxKind.TrueKeyword ||
        node.kind === ts.SyntaxKind.FalseKeyword ||
        node.kind === ts.SyntaxKind.NullKeyword ||
        node.kind === ts.SyntaxKind.ThisKeyword
    ) {
        return true;
    }
    if (ts.isIdentifier(node)) {
        const symbol = analysis.checker.getSymbolAtLocation(node);
        if (!symbol) return false;
        if (!isNeverWritten(analysis, workspace, symbol)) return false;
        if (isSurelyInitialized(analysis, workspace, node, symbol)) return true;
        return !checkInitialization && !mayBeReadFromExports(symbol);
    }
    if (ts.isPrefixUnaryExpression(node)) {
        const operators = [
            ts.SyntaxKind.PlusToken,
            ts.SyntaxKind.MinusToken,
            ts.SyntaxKind.ExclamationToken,
            ts.SyntaxKind.TildeToken,
        ];
        return (
            operators.includes(node.operator) &&
            stable(node.operand) &&
            hasOnlyPrimitiveTypes(analysis, workspace, node.operand)
        );
    }
    if (ts.isBinaryExpression(node)) {
        const kind = node.operatorToken.kind;
        if (isAssignmentOperator(kind) || kind === ts.SyntaxKind.CommaToken || kind === ts.SyntaxKind.InKeyword)
            return false;
        if (kind === ts.SyntaxKind.InstanceOfKeyword) return false;
        return (
            stable(node.left) &&
            stable(node.right) &&
            hasOnlyPrimitiveTypes(analysis, workspace, node.left) &&
            hasOnlyPrimitiveTypes(analysis, workspace, node.right)
        );
    }
    return false;
}

const statementListParents = (node: ts.Node) =>
    ts.isBlock(node) ||
    ts.isSourceFile(node) ||
    ts.isModuleBlock(node) ||
    ts.isCaseClause(node) ||
    ts.isDefaultClause(node);

/**
 * Proves that moving the evaluation of the expression to just before its statement, or the reverse,
 * evaluates it exactly once and in an order nothing can observe. Throws a Refusal when it can't.
 * Returns the statement, which sits directly in a statement list.
 */
export function statementEvaluatingExactlyOnceInOrder(
    analysis: Analysis,
    workspace: Workspace,
    selection: ts.Expression,
    /** The expression whose evaluation moves, when that isn't the selection (inlining moves the initializer). */
    movedExpression: ts.Node = selection,
): ts.Statement {
    const before: ts.Node[] = [];
    const notOnce = (node: ts.Node, why: string) =>
        new Refusal("not-evaluated-once", `The expression might not be evaluated exactly once: ${why}.`, node);
    // Parentheses and type assertions keep a reference, so `(o.m)()` still calls `m` with `o` as `this`.
    const reference = skipParenthesesUpward(selection);
    let child: ts.Node = selection;
    for (;;) {
        const parent: ts.Node = child.parent;
        if (!parent) throw notOnce(selection, "it is not inside a statement");
        const movesAName = ts.isIdentifier(skipParenthesesDownward(movedExpression as ts.Expression));
        if (ts.isTypeOfExpression(parent) && child === reference && movesAName) {
            throw new Refusal(
                "selection-is-reference",
                '`typeof` of a name that has no value gives "undefined", where reading the name throws.',
                selection,
            );
        }
        if (
            ts.isParenthesizedExpression(parent) ||
            ts.isAsExpression(parent) ||
            ts.isNonNullExpression(parent) ||
            ts.isSatisfiesExpression(parent) ||
            ts.isTypeAssertionExpression(parent) ||
            ts.isAwaitExpression(parent) ||
            ts.isSpreadElement(parent) ||
            ts.isTypeOfExpression(parent) ||
            ts.isVoidExpression(parent)
        ) {
            child = parent;
            continue;
        }
        if (
            ts.isPrefixUnaryExpression(parent) &&
            !(parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken)
        ) {
            child = parent;
            continue;
        }
        if (ts.isBinaryExpression(parent)) {
            const kind = parent.operatorToken.kind;
            const isRight = parent.right === child;
            if (!isRight && isAssignmentOperator(kind) && child === reference) {
                throw new Refusal(
                    "selection-is-reference",
                    "The expression is assigned to, so it is not a value.",
                    selection,
                );
            }
            if (
                isRight &&
                (kind === ts.SyntaxKind.AmpersandAmpersandToken ||
                    kind === ts.SyntaxKind.BarBarToken ||
                    kind === ts.SyntaxKind.QuestionQuestionToken ||
                    kind === ts.SyntaxKind.AmpersandAmpersandEqualsToken ||
                    kind === ts.SyntaxKind.BarBarEqualsToken ||
                    kind === ts.SyntaxKind.QuestionQuestionEqualsToken)
            ) {
                throw notOnce(parent, "it is after the first operand of a short-circuit operator");
            }
            if (isRight && !(kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(parent.left)))
                before.push(parent.left);
            if (!isRight && isAssignmentOperator(kind)) before.push(parent.left);
            child = parent;
            continue;
        }
        if (ts.isConditionalExpression(parent)) {
            if (parent.condition !== child) throw notOnce(parent, "it is in a branch of a conditional expression");
            child = parent;
            continue;
        }
        if (ts.isCallExpression(parent) || ts.isNewExpression(parent)) {
            if (parent.expression === child) {
                if (child === reference)
                    throw new Refusal(
                        "selection-is-reference",
                        "The expression is called, so its `this` would be lost.",
                        selection,
                    );
                if (ts.isCallExpression(parent) && parent.questionDotToken)
                    throw notOnce(parent, "it is part of an optional chain");
                child = parent;
                continue;
            }
            if (
                ts.isCallExpression(parent) &&
                (parent.questionDotToken || (parent.flags & ts.NodeFlags.OptionalChain) !== 0)
            ) {
                throw notOnce(parent, "it is part of an optional chain");
            }
            before.push(parent.expression);
            for (const argument of parent.arguments ?? []) {
                if (argument === child) break;
                before.push(argument);
            }
            child = parent;
            continue;
        }
        if (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) {
            if ((parent.flags & ts.NodeFlags.OptionalChain) !== 0)
                throw notOnce(parent, "it is part of an optional chain");
            if (parent.expression === child) {
                if (child === selection && !ts.isPropertyAccessExpression(parent)) {
                    // an element access reads its object first, so nothing precedes the selection
                }
                child = parent;
                continue;
            }
            if (ts.isElementAccessExpression(parent) && parent.argumentExpression === child) {
                before.push(parent.expression);
                child = parent;
                continue;
            }
            throw notOnce(parent, "it is a property name");
        }
        if (ts.isTemplateSpan(parent)) {
            child = parent;
            continue;
        }
        if (ts.isTemplateExpression(parent)) {
            for (const span of parent.templateSpans) {
                if (span === child) break;
                before.push(span.expression);
            }
            child = parent;
            continue;
        }
        if (ts.isArrayLiteralExpression(parent)) {
            for (const element of parent.elements) {
                if (element === child) break;
                before.push(element);
            }
            child = parent;
            continue;
        }
        if (ts.isPropertyAssignment(parent)) {
            if (parent.initializer !== child) throw notOnce(parent, "it is a computed property name");
            const literal = parent.parent;
            for (const property of literal.properties) {
                if (property === parent) break;
                if (ts.isPropertyAssignment(property) && !ts.isComputedPropertyName(property.name))
                    before.push(property.initializer);
                else if (ts.isShorthandPropertyAssignment(property)) before.push(property.name);
                else before.push(property);
            }
            child = literal;
            continue;
        }
        if (ts.isVariableDeclaration(parent)) {
            if (parent.initializer !== child) throw notOnce(parent, "it is not an initializer");
            const list = parent.parent;
            if (!ts.isVariableDeclarationList(list) || !ts.isVariableStatement(list.parent)) {
                throw notOnce(parent, "its declaration is not a statement of its own");
            }
            for (const earlier of list.declarations) {
                if (earlier === parent) break;
                if (earlier.initializer) before.push(earlier.initializer);
                if (!ts.isIdentifier(earlier.name)) before.push(earlier.name);
            }
            if (!ts.isIdentifier(parent.name)) before.push(parent.name);
            child = list.parent;
            break;
        }
        if (
            ts.isExpressionStatement(parent) ||
            ts.isReturnStatement(parent) ||
            ts.isThrowStatement(parent) ||
            (ts.isIfStatement(parent) && parent.expression === child) ||
            (ts.isSwitchStatement(parent) && parent.expression === child) ||
            ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.expression === child)
        ) {
            child = parent;
            break;
        }
        throw notOnce(
            parent,
            "it is in a loop condition, a nested function, or another place that runs a different number of times",
        );
    }
    const statement = child as ts.Statement;
    if (!statementListParents(statement.parent)) {
        throw notOnce(statement, "no statement can be placed before it, as it is not directly in a block");
    }
    if (!isStable(analysis, workspace, movedExpression)) {
        const unstable = before.find((node) => !isStable(analysis, workspace, node));
        if (unstable) {
            throw new Refusal(
                "evaluation-order",
                "Something evaluated before the expression in its statement might depend on it, or it on that.",
                unstable,
            );
        }
    }
    return statement;
}
