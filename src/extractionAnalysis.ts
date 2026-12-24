import ts from "typescript";
import { offsetOf, type PositionMap } from "./edits.js";
import type { Position, RefusalCode } from "./protocol.js";
import {
    bindsOwnArgumentsAndSuper,
    enclosingRuntimeFunction,
    isAssignmentTarget,
    isDirectEvalCall,
    isClassFieldInitializerBoundary,
    isRuntimeFunction,
    skipParenthesesDownward,
    skipParenthesesUpward,
} from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import { findTailReturn, type TailReturn } from "./tailReturn.js";
import { symbolKey, symbolsBoundBy } from "./verification.js";
import type { Workspace } from "./workspace.js";

/** Thrown while analyzing the selection when the refactoring must refuse. */
export class Refusal {
    constructor(
        readonly code: RefusalCode,
        readonly message: string,
        readonly node?: ts.Node,
        readonly suggestion?: string,
    ) {}
}

export type Selection =
    { kind: "expression"; expression: ts.Expression } | { kind: "statements"; statements: readonly ts.Statement[] };

/** A local of an enclosing function that the selection uses, which becomes a parameter. */
export interface Parameter {
    symbol: ts.Symbol;
    name: string;
    typeText: string;
    isWrittenInSelection: boolean;
}

/** How refusal messages name the function the selection moves into. */
export interface ExtractedFunctionWording {
    /** Such as "the arrow function". */
    theFunction: string;
    /** The message for a selection that uses `arguments`, `super` or `new.target`, given that use's text. */
    usesFunctionContext(use: string): string;
}

export interface SelectionRequest {
    /** Relative to the workspace root, or absolute. */
    file: string;
    start: Position;
    /** The position just after the selection. */
    end: Position;
}

/** The request's file and its selection as offsets, without the whitespace around the selection. */
export function selectedRange(workspace: Workspace, request: SelectionRequest) {
    const fileName = workspace.absolutePath(request.file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new Error(`The file ${request.file} is not part of the workspace.`);
    const rawStart = offsetOf(text, request.start);
    const rawEnd = offsetOf(text, request.end);
    if (rawStart === undefined || rawEnd === undefined || rawEnd < rawStart) {
        throw new Error(`The range is outside ${request.file}.`);
    }
    return { fileName, text, ...trimWhitespace(text, rawStart, rawEnd) };
}

/** The selection and the locals it uses, once every precondition of wrapping it in a function holds. */
export interface Extraction {
    selection: Selection;
    selectedNodes: readonly ts.Node[];
    parameters: Parameter[];
    /** Set when the selection contains `return`, so that the call takes over how the function ends. */
    tailReturn?: TailReturn;
}

function trimWhitespace(text: string, start: number, end: number) {
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    return { start, end };
}

/**
 * Members are looked up by spelling at run time, and the selected text doesn't change,
 * so only a type annotation can change which declaration a member resolves to.
 */
export const memberSymbolFlags = ts.SymbolFlags.Property | ts.SymbolFlags.Method | ts.SymbolFlags.Accessor;

export class ExtractionAnalysis {
    readonly checker: ts.TypeChecker;
    readonly text: string;
    private tailReturn: TailReturn | undefined;

    constructor(
        program: ts.Program,
        readonly sourceFile: ts.SourceFile,
        readonly start: number,
        readonly end: number,
        readonly naive: boolean,
        private readonly wording: ExtractedFunctionWording,
    ) {
        this.checker = program.getTypeChecker();
        this.text = sourceFile.text;
    }

    analyze(): Extraction {
        const selection = this.findSelection();
        const selectedNodes = selection.kind === "expression" ? [selection.expression] : selection.statements;
        if (selection.kind === "statements") this.tailReturn = findTailReturn(selection.statements, this.naive);
        if (!this.naive) {
            this.checkSelectionContext(selectedNodes[0]);
            if (selection.kind === "statements") this.checkNoDirectiveMoves(selection.statements[0]);
            if (selection.kind === "expression") this.checkExpressionIsValue(selection.expression);
            for (const node of selectedNodes) this.checkContents(node);
            this.checkNoDirectEval();
        }
        const parameters = this.findParameters(selectedNodes, selection.kind);
        if (!this.naive) this.checkDeclarationsStayInside(selection);
        return { selection, selectedNodes, parameters, tailReturn: this.tailReturn };
    }

    isInSelection(node: ts.Node): boolean {
        return node.getStart(this.sourceFile) >= this.start && node.end <= this.end;
    }

    private findSelection(): Selection {
        const statements = this.findSelectedStatements();
        if (statements) return { kind: "statements", statements };
        const expression = this.findSelectedExpression();
        if (expression) return { kind: "expression", expression };
        throw new Refusal(
            "invalid-selection",
            "The selection is not exactly one expression or whole statements of one block.",
            undefined,
            "Select a complete expression, or complete statements in the same block.",
        );
    }

    private findSelectedStatements(): readonly ts.Statement[] | undefined {
        let found: readonly ts.Statement[] | undefined;
        const visit = (node: ts.Node) => {
            if (found || node.getStart(this.sourceFile) > this.start || node.end < this.end) return;
            const list = statementListOf(node);
            if (list) {
                const first = list.findIndex((statement) => statement.getStart(this.sourceFile) === this.start);
                const last = list.findIndex((statement) => statement.end === this.end);
                if (first >= 0 && last >= first) {
                    found = list.slice(first, last + 1);
                    return;
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(this.sourceFile);
        return found;
    }

    private findSelectedExpression(): ts.Expression | undefined {
        let found: ts.Expression | undefined;
        const visit = (node: ts.Node) => {
            if (node.getStart(this.sourceFile) > this.start || node.end < this.end) return;
            if (node.getStart(this.sourceFile) === this.start && node.end === this.end && isExpressionKind(node)) {
                found ??= node as ts.Expression;
            }
            ts.forEachChild(node, visit);
        };
        visit(this.sourceFile);
        return found;
    }

    private checkSelectionContext(first: ts.Node) {
        for (let current: ts.Node | undefined = first.parent; current; current = current.parent) {
            if (ts.isEnumDeclaration(current)) {
                throw new Refusal("invalid-selection", "The selection is inside an enum declaration.", current);
            }
            if (ts.isDecorator(current))
                throw new Refusal("invalid-selection", "The selection is inside a decorator.", current);
            if (ts.isTypeNode(current) || ts.isHeritageClause(current)) {
                throw new Refusal("invalid-selection", "The selection is part of a type, not a value.", current);
            }
            if (ts.isWithStatement(current)) {
                throw new Refusal(
                    "invalid-selection",
                    "The selection is inside a `with` statement, which binds names dynamically.",
                    current,
                );
            }
            if (ts.getCombinedModifierFlags(current as ts.Declaration) & ts.ModifierFlags.Ambient) {
                throw new Refusal("invalid-selection", "The selection is in an ambient declaration.", current);
            }
        }
    }

    /**
     * A string literal statement can be a directive, which applies to the function whose body it starts:
     * it would no longer apply to the enclosing function, or it would become a directive of the new one.
     */
    private checkNoDirectiveMoves(first: ts.Statement) {
        if (!ts.isExpressionStatement(first) || !ts.isStringLiteral(first.expression)) return;
        throw new Refusal(
            "invalid-selection",
            `The selection starts with the string ${first.expression.getText(this.sourceFile)}, which is a directive such as "use strict" at the start of a function.`,
            first,
            "Shrink the selection to exclude the string.",
        );
    }

    private checkExpressionIsValue(expression: ts.Expression) {
        const parent = expression.parent;
        const notAValue = () =>
            new Refusal(
                "invalid-selection",
                "The selection is a name, not an expression that has a value.",
                expression,
            );
        if (ts.isPropertyAccessExpression(parent) && parent.name === expression) throw notAValue();
        if (ts.isQualifiedName(parent) || ts.isTypeNode(expression)) throw notAValue();
        if (ts.isShorthandPropertyAssignment(parent)) throw notAValue();
        if (
            ts.isJsxTagNameExpression(expression) &&
            (ts.isJsxOpeningLikeElement(parent) || ts.isJsxClosingElement(parent))
        ) {
            throw notAValue();
        }
        if (ts.isJsxElement(parent) || ts.isJsxFragment(parent) || ts.isJsxAttribute(parent)) {
            throw new Refusal(
                "invalid-selection",
                "The selection is a JSX child or attribute value, where a call would be text or need braces.",
                expression,
            );
        }
        const declarationName = (parent as ts.NamedDeclaration).name;
        if (declarationName === expression && !ts.isPropertyAccessExpression(parent)) throw notAValue();
        if (ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent)) throw notAValue();
        if (ts.isExpressionStatement(parent) && ts.isStringLiteral(expression) && isPrologueDirective(parent)) {
            throw new Refusal("invalid-selection", 'The selection is a directive such as "use strict".', expression);
        }
        if (ts.isSpreadElement(expression) || ts.isOmittedExpression(expression)) throw notAValue();
        if (ts.isPrivateIdentifier(expression)) throw notAValue();
        if (ts.isTaggedTemplateExpression(parent) && parent.template === expression) {
            throw new Refusal(
                "invalid-selection",
                "The selection is the template of a tagged template, which the tag receives in parts, not as a value.",
                expression,
            );
        }

        if (isAssignmentTarget(expression)) {
            throw new Refusal(
                "selection-is-reference",
                "The selected expression is assigned to, so it denotes a variable, not a value.",
                expression,
            );
        }
        const outer = skipParenthesesUpward(expression);
        const outerParent = outer.parent;
        const unparenthesized = skipParenthesesDownward(expression);
        if (ts.isDeleteExpression(outerParent) || ts.isTypeOfExpression(outerParent)) {
            // Parentheses and type assertions keep a name a reference, so `typeof (name)` doesn't throw either.
            if (ts.isDeleteExpression(outerParent) || ts.isIdentifier(unparenthesized)) {
                throw new Refusal(
                    "selection-is-reference",
                    "The operand of `delete` or `typeof` is a reference, not a value.",
                    expression,
                );
            }
        }
        const isCallee =
            ((ts.isCallExpression(outerParent) || ts.isNewExpression(outerParent)) &&
                outerParent.expression === outer) ||
            (ts.isTaggedTemplateExpression(outerParent) && outerParent.tag === outer);
        if (
            isCallee &&
            (ts.isPropertyAccessExpression(unparenthesized) || ts.isElementAccessExpression(unparenthesized))
        ) {
            throw new Refusal(
                "selection-is-reference",
                "The selected member is called as a method; extracting it would lose the `this` it is called with.",
                expression,
            );
        }
        if (
            ts.isOptionalChain(outerParent) &&
            (outerParent as ts.PropertyAccessExpression).expression === outer &&
            isOptionalChainPart(expression)
        ) {
            throw new Refusal(
                "selection-is-reference",
                "The selection is part of an optional chain; extracting it would change where the chain short-circuits.",
                expression,
            );
        }
    }

    /** Checks `arguments`, `super`, `new.target`, `await`, `yield`, and jumps inside the selection. */
    private checkContents(selected: ts.Node) {
        type Context = [insideFunction: boolean, insideOwnArgumentsBinder: boolean, jumpTargets: JumpTargets];
        const visit = (node: ts.Node, context: Context, memberContext: Context) => {
            const [insideFunction, insideOwnArgumentsBinder, jumpTargets] = context;
            this.checkNode(node, insideFunction, insideOwnArgumentsBinder, jumpTargets);
            const runsLater = isRuntimeFunction(node) || isClassFieldInitializerBoundary(node);
            const nextTargets = isRuntimeFunction(node)
                ? { labels: [], loops: 0, switches: 0 }
                : jumpTargetsInside(node, jumpTargets);
            const inside: Context = [
                insideFunction || isRuntimeFunction(node),
                insideOwnArgumentsBinder || bindsOwnArgumentsAndSuper(node) || isClassFieldInitializerBoundary(node),
                nextTargets,
            ];
            const nextMemberContext = runsLater ? context : memberContext;
            ts.forEachChild(node, (child) => {
                // A member's computed name and its decorators are evaluated where the member is declared,
                // not when the member runs.
                if (ts.isDecorator(child) && ts.isParameter(node)) visit(child, memberContext, memberContext);
                else if (runsLater && (ts.isDecorator(child) || ts.isComputedPropertyName(child))) {
                    visit(child, context, memberContext);
                } else visit(child, inside, nextMemberContext);
            });
        };
        const outermost: Context = [false, false, { labels: [], loops: 0, switches: 0 }];
        visit(selected, outermost, outermost);
    }

    private checkNode(
        node: ts.Node,
        insideFunction: boolean,
        insideOwnArgumentsBinder: boolean,
        jumpTargets: JumpTargets,
    ) {
        if (!insideOwnArgumentsBinder) {
            const isNewTarget = ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.NewKeyword;
            const isArguments = ts.isIdentifier(node) && node.text === "arguments" && this.isImplicitArguments(node);
            if (node.kind === ts.SyntaxKind.SuperKeyword || isNewTarget || isArguments) {
                throw new Refusal(
                    "arguments-or-super",
                    this.wording.usesFunctionContext(node.getText(this.sourceFile)),
                    node,
                );
            }
        }
        if (insideFunction) return;
        if (ts.isAwaitExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier)) {
            throw new Refusal("contains-await", "The selection contains `await`.", node);
        }
        if (ts.isVariableDeclarationList(node) && (node.flags & ts.NodeFlags.AwaitUsing) === ts.NodeFlags.AwaitUsing) {
            throw new Refusal("contains-await", "The selection contains `await using`.", node);
        }
        if (ts.isYieldExpression(node)) {
            throw new Refusal(
                "non-local-control-flow",
                "The selection contains `yield`, which can't cross a function boundary.",
                node,
            );
        }
        if (ts.isReturnStatement(node)) this.checkReturn(node);
        if (ts.isBreakOrContinueStatement(node)) this.checkJump(node, jumpTargets);
    }

    private checkReturn(node: ts.ReturnStatement) {
        if (!this.tailReturn) {
            throw new Refusal(
                "non-local-control-flow",
                `The selection contains \`return\`, which would return from ${this.wording.theFunction} instead, and the selection is not the last statements of the enclosing function's body.`,
                node,
                "Extend the selection to the end of the function's body.",
            );
        }
        if (this.tailReturn.isBareCall && node.expression) {
            throw new Refusal(
                "non-local-control-flow",
                `The selection contains \`return\` with a value in a constructor, setter or async generator, where \`return\` with a call of ${this.wording.theFunction} would not do the same.`,
                node,
            );
        }
    }

    private checkJump(node: ts.BreakOrContinueStatement, jumpTargets: JumpTargets) {
        const keyword = ts.isBreakStatement(node) ? "break" : "continue";
        let staysInside: boolean;
        if (node.label) staysInside = jumpTargets.labels.includes(node.label.text);
        else if (ts.isBreakStatement(node)) staysInside = jumpTargets.loops + jumpTargets.switches > 0;
        else staysInside = jumpTargets.loops > 0;
        if (!staysInside) {
            throw new Refusal(
                "non-local-control-flow",
                `The selection contains a \`${keyword}\` whose target is outside it.`,
                node,
            );
        }
    }

    private isImplicitArguments(identifier: ts.Identifier): boolean {
        const symbol = this.checker.getSymbolAtLocation(identifier);
        return !symbol?.declarations || symbol.declarations.length === 0;
    }

    private checkNoDirectEval() {
        let found: ts.Node | undefined;
        forEachDescendant(this.sourceFile, (node) => {
            if (!found && isDirectEvalCall(node)) found = node;
        });
        if (found) {
            throw new Refusal(
                "direct-eval",
                "The file calls `eval` directly, which can read and write local variables by name.",
                found,
            );
        }
    }

    isLocalVariable(symbol: ts.Symbol): boolean {
        if (!(symbol.flags & (ts.SymbolFlags.BlockScopedVariable | ts.SymbolFlags.FunctionScopedVariable)))
            return false;
        const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
        if (!declaration || declaration.getSourceFile() !== this.sourceFile) return false;
        if (enclosingRuntimeFunction(declaration)) return true;
        if (ts.isVariableDeclaration(declaration) || ts.isBindingElement(declaration)) {
            const list = findAncestor(declaration, ts.isVariableDeclarationList);
            if (!list) return false;
            if (!(list.flags & ts.NodeFlags.BlockScoped)) return false;
            const statement = list.parent;
            return !(
                ts.isVariableStatement(statement) &&
                (ts.isSourceFile(statement.parent) || ts.isModuleBlock(statement.parent))
            );
        }
        return ts.isCatchClause(declaration.parent);
    }

    /** The occurrences, anywhere in the file, of identifiers that bind (as a value) to the symbol. */
    private occurrencesOf(symbol: ts.Symbol): ts.Identifier[] {
        const occurrences: ts.Identifier[] = [];
        forEachDescendant(this.sourceFile, (node) => {
            if (ts.isIdentifier(node) && symbolsBoundBy(this.checker, node).includes(symbol)) occurrences.push(node);
        });
        return occurrences;
    }

    private findParameters(selectedNodes: readonly ts.Node[], kind: Selection["kind"]): Parameter[] {
        const parameters: Parameter[] = [];
        const occurrencesBySymbol = new Map<ts.Symbol, ts.Identifier[]>();
        for (const selected of selectedNodes) {
            const visit = (node: ts.Node) => {
                if (ts.isIdentifier(node)) {
                    for (const symbol of symbolsBoundBy(this.checker, node)) {
                        if (!this.isLocalVariable(symbol)) continue;
                        const declaration = symbol.valueDeclaration ?? symbol.declarations![0];
                        if (this.isInSelection(declaration)) continue;
                        const list = occurrencesBySymbol.get(symbol) ?? [];
                        list.push(node);
                        occurrencesBySymbol.set(symbol, list);
                    }
                }
                ts.forEachChild(node, visit);
            };
            visit(selected);
        }
        for (const [symbol, occurrences] of occurrencesBySymbol) {
            const isWrittenInSelection = occurrences.some(isAssignmentTarget);
            const declaration = symbol.valueDeclaration ?? symbol.declarations![0];
            if (!this.naive) {
                if (kind === "expression" && isWrittenInSelection) {
                    throw new Refusal(
                        "expression-writes-variable",
                        `The selected expression assigns \`${symbol.name}\`; ${this.wording.theFunction} would assign only its parameter.`,
                        occurrences.find(isAssignmentTarget),
                    );
                }
                this.checkNotCapturedAndMutable(symbol);
                this.checkNoTemporalDeadZone(symbol, declaration);
                if (isWrittenInSelection) this.checkWritesSurviveExceptions(symbol, declaration);
                if (this.tailReturn) this.checkNotAliasedByArguments(symbol, isWrittenInSelection);
            }
            parameters.push({
                symbol,
                name: symbol.name,
                typeText: this.parameterTypeText(symbol, occurrences, isWrittenInSelection),
                isWrittenInSelection: isWrittenInSelection && kind === "statements",
            });
        }
        if (!this.naive) this.checkTypesDoNotNameParameters(parameters);
        return parameters;
    }

    /** Inside the parameter list, `typeof name` would refer to the parameter, not the original variable. */
    private checkTypesDoNotNameParameters(parameters: Parameter[]) {
        for (const parameter of parameters) {
            for (const other of parameters) {
                if (new RegExp(`\\btypeof\\s+${other.name}\\b`).test(parameter.typeText)) {
                    throw new Refusal(
                        "type-not-nameable",
                        `The type of \`${parameter.name}\` can only be written as \`${parameter.typeText}\`, which inside the parameter list would refer to the parameter \`${other.name}\`.`,
                    );
                }
            }
        }
    }

    /** A copy goes stale if the variable is assigned anywhere while a closure may read or write the original. */
    private checkNotCapturedAndMutable(symbol: ts.Symbol) {
        const declaration = symbol.valueDeclaration ?? symbol.declarations![0];
        const declaringCode = enclosingDeferredCode(declaration);
        const occurrences = this.occurrencesOf(symbol);
        const isAssignedAfterDeclaration =
            occurrences.some(isAssignmentTarget) || this.mayBeAssignedByVarDeclaration(symbol);
        if (!isAssignedAfterDeclaration) return;
        const inClosure = occurrences.find((occurrence) => enclosingDeferredCode(occurrence) !== declaringCode);
        if (inClosure) {
            throw new Refusal(
                "captured-variable",
                `\`${symbol.name}\` is assigned, and a closure uses it, so a copy passed to ${this.wording.theFunction} could go stale.`,
                inClosure,
            );
        }
    }

    /**
     * Outside strict mode, `arguments` aliases the parameters. A write that stays in the new function's parameter
     * would not show in an `arguments` object that outlives the call, and a write to an `arguments` object that
     * the selection can reach would not show in the new function's parameter. Whether the code runs in strict mode
     * depends on how it is compiled and loaded, so this doesn't try to tell.
     */
    private checkNotAliasedByArguments(symbol: ts.Symbol, isWrittenInSelection: boolean) {
        const parameter = symbol.declarations?.find((declaration) => findAncestor(declaration, ts.isParameter));
        if (!parameter) return;
        forEachDescendant(enclosingRuntimeFunction(parameter)!, (node) => {
            if (!ts.isIdentifier(node) || node.text !== "arguments" || !this.isImplicitArguments(node)) return;
            if (!isWrittenInSelection && isReadOfOneMember(node)) return;
            const change = isWrittenInSelection ? "is assigned" : "is used";
            throw new Refusal(
                "captured-variable",
                `\`${symbol.name}\` ${change}, and \`arguments\` can alias it, so a copy passed to ${this.wording.theFunction} could go stale.`,
                node,
            );
        });
    }

    /**
     * A `var` declaration with an initializer, or in a `for…in` or `for…of` head, assigns the variable each time it runs,
     * also when another declaration of the name, or a parameter, came first.
     * Only one that runs once, before the selection, is the variable's initialization.
     */
    private mayBeAssignedByVarDeclaration(symbol: ts.Symbol): boolean {
        if (!(symbol.flags & ts.SymbolFlags.FunctionScopedVariable)) return false;
        const declarations = symbol.declarations ?? [];
        const assigning = declarations.filter((declaration) => {
            // A name in a destructuring pattern is assigned by the declaration that holds the pattern.
            const variable = ts.isBindingElement(declaration)
                ? findAncestor(declaration, ts.isVariableDeclaration)
                : declaration;
            if (!variable || !ts.isVariableDeclaration(variable)) return false;
            const holder = variable.parent.parent;
            return variable.initializer !== undefined || ts.isForInStatement(holder) || ts.isForOfStatement(holder);
        });
        if (assigning.length === 0) return false;
        if (declarations.length > 1) return true;
        const declaration = assigning[0];
        if (declaration.end > this.start) return true;
        const declaringFunction = enclosingRuntimeFunction(declaration);
        for (let current = declaration.parent; current && current !== declaringFunction; current = current.parent) {
            if (ts.isIterationStatement(current, false)) return true;
        }
        for (
            let current: ts.Node | undefined = this.firstSelectedNode();
            current && current !== declaringFunction;
            current = current.parent
        ) {
            if (ts.isFunctionDeclaration(current)) return true;
        }
        return false;
    }

    private checkNoTemporalDeadZone(symbol: ts.Symbol, declaration: ts.Declaration) {
        const refusal = () =>
            new Refusal(
                "possible-temporal-dead-zone",
                `\`${symbol.name}\` might be read before it is initialized; passing it as an argument would throw earlier than the original code.`,
                declaration,
            );
        const list = declarationListOf(declaration);
        if (!list) {
            if (this.isInDefaultValueBeforeParameter(declaration)) throw refusal();
            return;
        }
        const isBlockScoped = (list.flags & ts.NodeFlags.BlockScoped) !== 0;
        if (!isBlockScoped) return;
        const declarationStatement = list.parent;
        // A loop has initialized its variable before its body runs.
        const isInBodyOfItsLoop =
            ts.isIterationStatement(declarationStatement, false) &&
            declarationStatement.statement.getStart(this.sourceFile) <= this.start &&
            declarationStatement.statement.end >= this.end;
        if (!isInBodyOfItsLoop && declarationStatement.end > this.start) throw refusal();
        if (ts.isCaseClause(declarationStatement.parent) || ts.isDefaultClause(declarationStatement.parent))
            throw refusal();
        const declaringFunction = enclosingRuntimeFunction(declaration);
        for (
            let current: ts.Node | undefined = this.firstSelectedNode();
            current && current !== declaringFunction;
            current = current.parent
        ) {
            if (ts.isFunctionDeclaration(current)) throw refusal();
        }
    }

    /** A parameter is uninitialized while the default values of the parameters up to it are evaluated. */
    private isInDefaultValueBeforeParameter(declaration: ts.Declaration): boolean {
        const parameter = findAncestor(declaration, ts.isParameter);
        if (!parameter) return false;
        const parameters = parameter.parent.parameters;
        return parameters
            .slice(0, parameters.indexOf(parameter) + 1)
            .some((earlier) => earlier.pos <= this.start && this.end <= earlier.end);
    }

    private firstSelectedNode(): ts.Node {
        let found: ts.Node = this.sourceFile;
        const visit = (node: ts.Node) => {
            if (node.getStart(this.sourceFile) <= this.start && node.end >= this.end) {
                found = node;
                ts.forEachChild(node, visit);
            }
        };
        ts.forEachChild(this.sourceFile, visit);
        return found;
    }

    private checkWritesSurviveExceptions(symbol: ts.Symbol, declaration: ts.Declaration) {
        const declaringFunction = enclosingRuntimeFunction(declaration);
        let child: ts.Node = this.firstSelectedNode();
        for (
            let current = child.parent;
            current && current !== declaringFunction;
            child = current, current = current.parent
        ) {
            const isInTryBlock = ts.isTryStatement(current) && current.tryBlock === child;
            const isInCatchWithFinally =
                ts.isCatchClause(child) && ts.isTryStatement(current) && current.finallyBlock !== undefined;
            if (isInTryBlock || isInCatchWithFinally) {
                throw new Refusal(
                    "writes-lost-on-exception",
                    `The selection assigns \`${symbol.name}\` inside a \`try\`; if it throws, the assignment would be lost.`,
                    current,
                );
            }
        }
    }

    private parameterTypeText(symbol: ts.Symbol, occurrences: ts.Identifier[], isWritten: boolean): string {
        const declaredType = this.checker.getTypeOfSymbol(symbol);
        let type = declaredType;
        if (!isWritten) {
            const narrowedTypes = occurrences.map((occurrence) => this.checker.getTypeAtLocation(occurrence));
            if (narrowedTypes.every((narrowed) => narrowed === narrowedTypes[0])) type = narrowedTypes[0];
        }
        return this.typeText(type, occurrences[0]);
    }

    typeText(type: ts.Type, node: ts.Node): string {
        const text = this.checker.typeToString(
            type,
            node,
            ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope,
        );
        // `...` also marks what the compiler left out, but a rest parameter or element is written with it.
        if (!this.naive && /\(Anonymous|__type|__object|\.\.\.(?![\w$[(])/.test(text)) {
            throw new Refusal("type-not-nameable", `The type \`${text}\` can't be written in an annotation.`, node);
        }
        return text;
    }

    /**
     * `var` and function declarations are hoisted to the enclosing function, and a `let`, `const` or class used after
     * the selection would need its temporal dead zone and constness kept, so the specification refuses both.
     */
    private checkDeclarationsStayInside(selection: Selection) {
        if (selection.kind === "expression") return;
        for (const statement of selection.statements) {
            if (ts.isVariableStatement(statement) && statement.declarationList.flags & ts.NodeFlags.Using) {
                throw new Refusal(
                    "declaration-escapes",
                    `A \`using\` declaration would be disposed when ${this.wording.theFunction} returns instead of at the end of its block.`,
                    statement,
                );
            }
        }
        const declaredSymbols = new Set<ts.Symbol>();
        for (const statement of selection.statements) {
            const visit = (node: ts.Node, insideFunction: boolean) => {
                if (!insideFunction && isHoistedDeclaration(node)) {
                    throw new Refusal(
                        "hoisted-declaration",
                        "The selection declares a `var` or a function, which is hoisted to the enclosing function.",
                        node,
                    );
                }
                const name = (node as ts.NamedDeclaration).name;
                if (name && ts.isIdentifier(name) && isDeclarationNode(node)) {
                    const symbol = this.checker.getSymbolAtLocation(name);
                    if (symbol) declaredSymbols.add(symbol);
                }
                ts.forEachChild(node, (child) => {
                    visit(child, insideFunction || isRuntimeFunction(node));
                });
            };
            visit(statement, false);
        }
        for (const symbol of declaredSymbols) {
            const outside = this.occurrencesOf(symbol).filter((occurrence) => !this.isInSelection(occurrence));
            if (outside.length > 0) {
                throw new Refusal(
                    "declaration-escapes",
                    `\`${symbol.name}\` is declared in the selection and used after it.`,
                    outside[0],
                    "Move the declaration out of the selection, or extend the selection to include its uses.",
                );
            }
        }
    }

    expressionReturnTypeText(expression: ts.Expression): string {
        return this.typeText(typeAsUsed(this.checker, expression), expression);
    }

    lineIndentation(position: number): string {
        const lineStart = this.text.lastIndexOf("\n", position - 1) + 1;
        return /^[ \t]*/.exec(this.text.slice(lineStart))![0];
    }

    /** Starts of the selection's lines after the first, except lines that start inside a string or template literal. */
    indentableLineStarts(): number[] {
        const literalRanges: [number, number][] = [];
        forEachDescendant(this.sourceFile, (node) => {
            if (node.end <= this.start || node.getStart(this.sourceFile) >= this.end) return;
            if (
                ts.isStringLiteral(node) ||
                ts.isNoSubstitutionTemplateLiteral(node) ||
                ts.isTemplateLiteralToken(node)
            ) {
                literalRanges.push([node.getStart(this.sourceFile), node.end]);
            }
        });
        const starts: number[] = [];
        for (
            let index = this.text.indexOf("\n", this.start);
            index >= 0 && index < this.end;
            index = this.text.indexOf("\n", index + 1)
        ) {
            const lineStart = index + 1;
            if (lineStart >= this.end) break;
            const isInsideLiteral = literalRanges.some(([from, to]) => lineStart > from && lineStart < to);
            if (isInsideLiteral && !this.naive) continue;
            if (this.text[lineStart] === "\n" || this.text.startsWith("\r\n", lineStart)) continue;
            starts.push(lineStart);
        }
        return starts;
    }

    /**
     * Without a semicolon, a line that now starts with `(` or `[` would continue the statement before it
     * as a call or an element access.
     */
    startsStatementAfterUnterminatedLine(first: ts.Node): boolean {
        const statement = findAncestor(first, (node) => ts.isStatement(node) || ts.isSourceFile(node));
        if (!statement || ts.isSourceFile(statement) || statement.getStart(this.sourceFile) !== this.start)
            return false;
        const container = statement.parent;
        if (!("statements" in container)) return false;
        const siblings = container.statements as ts.NodeArray<ts.Statement>;
        const index = siblings.indexOf(statement as ts.Statement);
        return index > 0 && !this.endsWhereItsTextEnds(siblings[index - 1]);
    }

    /**
     * True when the selection ends a statement that has no semicolon, and the next token could continue a call there.
     * The statement may have ended only because that token can't continue what it ended with, such as `count++`
     * or an arrow function's block before a line that starts with `(`; a call in its place would be continued.
     */
    nextTokenWouldContinueACallThatEndsTheStatement(lastSelected: ts.Node): boolean {
        const statement = findAncestor(lastSelected, ts.isStatement);
        if (!statement || statement.end !== this.end || this.text[this.end - 1] === ";") return false;
        const scanner = ts.createScanner(
            ts.ScriptTarget.Latest,
            true,
            this.sourceFile.languageVariant,
            this.text,
            undefined,
            this.end,
        );
        const token = scanner.scan();
        const isKeyword = token >= ts.SyntaxKind.FirstKeyword && token <= ts.SyntaxKind.LastKeyword;
        if (isKeyword) return token === ts.SyntaxKind.InKeyword || token === ts.SyntaxKind.InstanceOfKeyword;
        return !tokensThatCantContinueACall.has(token);
    }

    /** True when whatever follows the statement can't continue it: it ends with `;`, or its syntax ends with its block. */
    private endsWhereItsTextEnds(statement: ts.Statement): boolean {
        if (this.text[statement.end - 1] === ";") return true;
        if (ts.isIfStatement(statement)) {
            return this.endsWhereItsTextEnds(statement.elseStatement ?? statement.thenStatement);
        }
        if (ts.isDoStatement(statement)) return true;
        if (
            ts.isIterationStatement(statement, false) ||
            ts.isLabeledStatement(statement) ||
            ts.isWithStatement(statement)
        ) {
            return this.endsWhereItsTextEnds(statement.statement);
        }
        if (ts.isFunctionDeclaration(statement)) return statement.body !== undefined;
        return statementsThatEndWithTheirBlock.has(statement.kind);
    }
}

/** Tokens that, after a line break, start a new statement rather than continue a call before them. */
const tokensThatCantContinueACall = new Set([
    ts.SyntaxKind.CloseBraceToken,
    ts.SyntaxKind.OpenBraceToken,
    ts.SyntaxKind.SemicolonToken,
    ts.SyntaxKind.EndOfFileToken,
    ts.SyntaxKind.Identifier,
    ts.SyntaxKind.PrivateIdentifier,
    ts.SyntaxKind.StringLiteral,
    ts.SyntaxKind.NumericLiteral,
    ts.SyntaxKind.BigIntLiteral,
    ts.SyntaxKind.PlusPlusToken,
    ts.SyntaxKind.MinusMinusToken,
    ts.SyntaxKind.ExclamationToken,
    ts.SyntaxKind.TildeToken,
]);

const statementsThatEndWithTheirBlock = new Set([
    ts.SyntaxKind.Block,
    ts.SyntaxKind.ClassDeclaration,
    ts.SyntaxKind.TryStatement,
    ts.SyntaxKind.SwitchStatement,
    ts.SyntaxKind.EnumDeclaration,
    ts.SyntaxKind.InterfaceDeclaration,
]);

/**
 * The expression's type as its context uses it: a literal widens (`"on"` to `string`)
 * unless a `const` declaration or a contextual type keeps it.
 */
export function typeAsUsed(checker: ts.TypeChecker, expression: ts.Expression): ts.Type {
    const parent = expression.parent;
    if (
        ts.isVariableDeclaration(parent) &&
        parent.initializer === expression &&
        !parent.type &&
        ts.isIdentifier(parent.name)
    ) {
        return checker.getTypeAtLocation(parent.name);
    }
    const type = checker.getTypeAtLocation(expression);
    if (type.flags & ts.TypeFlags.Literal && !checker.getContextualType(expression))
        return checker.getBaseTypeOfLiteralType(type);
    return type;
}

/** The outermost node with exactly this span. */
export function findNodeAt(sourceFile: ts.SourceFile, start: number, end: number): ts.Node | undefined {
    let found: ts.Node | undefined;
    forEachDescendant(sourceFile, (node) => {
        if (!found && node.getStart(sourceFile) === start && node.end === end) found = node;
    });
    return found;
}

export function checkIdentifierBindsTo(
    checker: ts.TypeChecker,
    sourceFile: ts.SourceFile,
    position: number,
    parameter: Parameter,
    editMap: PositionMap,
): string | undefined {
    let found: ts.Identifier | undefined;
    forEachDescendant(sourceFile, (node) => {
        if (ts.isIdentifier(node) && node.getStart(sourceFile) === position) found = node;
    });
    if (!found || found.text !== parameter.name) return `The argument for \`${parameter.name}\` is not where expected.`;
    const symbol = checker.getSymbolAtLocation(found);
    const expected = symbolKey(parameter.symbol, (fileName, oldPosition) => editMap.oldToNew(fileName, oldPosition));
    const actual = symbol && symbolKey(symbol, (_, newPosition) => newPosition);
    if (actual !== expected) return `The argument \`${parameter.name}\` would not refer to the original variable.`;
    return undefined;
}

interface JumpTargets {
    labels: string[];
    loops: number;
    switches: number;
}

function jumpTargetsInside(node: ts.Node, targets: JumpTargets): JumpTargets {
    if (ts.isLabeledStatement(node)) return { ...targets, labels: [...targets.labels, node.label.text] };
    if (ts.isIterationStatement(node, false)) return { ...targets, loops: targets.loops + 1 };
    if (ts.isSwitchStatement(node)) return { ...targets, switches: targets.switches + 1 };
    return targets;
}

function statementListOf(node: ts.Node): readonly ts.Statement[] | undefined {
    if (ts.isBlock(node) || ts.isSourceFile(node) || ts.isModuleBlock(node)) return node.statements;
    if (ts.isCaseClause(node) || ts.isDefaultClause(node)) return node.statements;
    return undefined;
}

function isExpressionKind(node: ts.Node): boolean {
    // The compiler counts `null` as part of a type wherever it appears.
    const isNullValue = node.kind === ts.SyntaxKind.NullKeyword && !ts.isLiteralTypeNode(node.parent);
    if (ts.isPartOfTypeNode(node) && !isNullValue) return false;
    return (
        ts.isExpression(node) &&
        !ts.isOmittedExpression(node) &&
        !ts.isSpreadElement(node) &&
        node.kind !== ts.SyntaxKind.SuperKeyword &&
        !ts.isTemplateLiteralToken(node)
    );
}

function isHoistedDeclaration(node: ts.Node): boolean {
    if (ts.isFunctionDeclaration(node)) return true;
    return ts.isVariableDeclarationList(node) && (node.flags & ts.NodeFlags.BlockScoped) === 0;
}

function isDeclarationNode(node: ts.Node): boolean {
    return (
        ts.isVariableDeclaration(node) ||
        ts.isBindingElement(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) ||
        ts.isEnumDeclaration(node) ||
        ts.isModuleDeclaration(node)
    );
}

/** The `let`, `const` or `var` list that declares the variable; undefined for a parameter or a catch variable. */
function declarationListOf(declaration: ts.Declaration): ts.VariableDeclarationList | undefined {
    let current: ts.Node = declaration;
    while (ts.isBindingElement(current) || ts.isObjectBindingPattern(current) || ts.isArrayBindingPattern(current))
        current = current.parent;
    if (ts.isVariableDeclaration(current) && ts.isVariableDeclarationList(current.parent)) return current.parent;
    return undefined;
}

function isPrologueDirective(statement: ts.ExpressionStatement): boolean {
    const list = statementListOf(statement.parent);
    if (!list) return false;
    for (const candidate of list) {
        if (!ts.isExpressionStatement(candidate) || !ts.isStringLiteral(candidate.expression)) return false;
        if (candidate === statement) return true;
    }
    return false;
}

/** `object.member` or `object[index]` that is only read, so nothing gets hold of the object itself. */
function isReadOfOneMember(object: ts.Identifier): boolean {
    const access = object.parent;
    if (!ts.isPropertyAccessExpression(access) && !ts.isElementAccessExpression(access)) return false;
    if (access.expression !== object) return false;
    const outer = skipParenthesesUpward(access);
    const isCalled =
        (ts.isCallExpression(outer.parent) && outer.parent.expression === outer) ||
        (ts.isTaggedTemplateExpression(outer.parent) && outer.parent.tag === outer);
    return !isCalled && !isAssignmentTarget(access) && !ts.isDeleteExpression(outer.parent);
}

function isOptionalChainPart(expression: ts.Expression): boolean {
    let current: ts.Node = skipParenthesesDownward(expression);
    while (
        ts.isPropertyAccessExpression(current) ||
        ts.isElementAccessExpression(current) ||
        ts.isCallExpression(current) ||
        ts.isNonNullExpression(current)
    ) {
        if (ts.isOptionalChain(current) && "questionDotToken" in current && current.questionDotToken) return true;
        current = current.expression;
    }
    return false;
}

/** The function or the class field that the node is in: its code runs at another time than the code around it. */
function enclosingDeferredCode(node: ts.Node): ts.Node | undefined {
    return findAncestor(node.parent, (ancestor) => isRuntimeFunction(ancestor) || ts.isPropertyDeclaration(ancestor));
}

/**
 * True when the expression is what `new` constructs, or the object at the start of it: `new a.b.C()` constructs
 * `a.b.C`, and a call in there would end what is constructed early, unless the call is in parentheses.
 */
export function startsWhatNewConstructs(expression: ts.Expression): boolean {
    let current: ts.Node = expression;
    for (;;) {
        const parent = current.parent;
        const isAccess =
            ts.isPropertyAccessExpression(parent) ||
            ts.isElementAccessExpression(parent) ||
            ts.isNonNullExpression(parent);
        if (!isAccess || parent.expression !== current) break;
        current = parent;
    }
    return ts.isNewExpression(current.parent) && current.parent.expression === current;
}

export function isLowerPrecedenceThanAssignment(expression: ts.Expression): boolean {
    return ts.isBinaryExpression(expression) && expression.operatorToken.kind === ts.SyntaxKind.CommaToken;
}

export function findAncestor<T extends ts.Node>(node: ts.Node, predicate: (node: ts.Node) => node is T): T | undefined;
export function findAncestor(node: ts.Node, predicate: (node: ts.Node) => boolean): ts.Node | undefined;
export function findAncestor(node: ts.Node, predicate: (node: ts.Node) => boolean): ts.Node | undefined {
    for (let current: ts.Node | undefined = node; current; current = current.parent) {
        if (predicate(current)) return current;
    }
    return undefined;
}
