import ts from "typescript";
import { commitMessage, enclosingPhrase } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { lineIndentation, newlineOf } from "./expressionSupport.js";
import { enclosingNode, hasComment, offsetOfCursor, refusingWith, trailerFor } from "./cursorSupport.js";
import { analyze, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { isAssignmentTarget, isRuntimeFunction } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface UnrollLoopRequest {
    file: string;
    position: Position;
}

const maximumIterations = 10;

export function unrollLoop(workspace: Workspace, request: UnrollLoopRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const loop = enclosingNode(
            sourceFile,
            offset,
            (node): node is ts.ForStatement | ts.ForOfStatement => ts.isForStatement(node) || ts.isForOfStatement(node),
        );
        const notUnrollable = (why: string, node?: ts.Node) => new Refusal("not-an-unrollable-loop", why, node ?? loop);
        if (!loop) throw notUnrollable("The cursor is not on a for loop.");
        if (offset > loop.statement.getStart(sourceFile)) throw notUnrollable("Put the cursor on the loop header.");
        if (!ts.isBlock(loop.statement)) throw notUnrollable("The loop body is not a block.");
        if (!(
            ts.isBlock(loop.parent) ||
            ts.isSourceFile(loop.parent) ||
            ts.isCaseClause(loop.parent) ||
            ts.isDefaultClause(loop.parent) ||
            ts.isModuleBlock(loop.parent)
        )) {
            throw notUnrollable("The loop is not directly in a block, so several copies could not take its place.");
        }
        if (ts.isForOfStatement(loop) && loop.awaitModifier) throw notUnrollable("A for await loop is not unrolled.");
        const body = loop.statement;
        const header = text.slice(loop.getStart(sourceFile), body.getStart(sourceFile));
        if (hasComment(header))
            throw new Refusal("comment-would-be-lost", "The loop header has a comment that would be deleted.", loop);

        let variable: ts.VariableDeclaration;
        let keyword: string;
        let values: string[];
        if (ts.isForOfStatement(loop)) {
            const initializer = loop.initializer;
            if (
                !ts.isVariableDeclarationList(initializer) ||
                initializer.declarations.length !== 1 ||
                !ts.isIdentifier(initializer.declarations[0].name)
            ) {
                throw notUnrollable("The loop variable is not one declared name.");
            }
            if ((initializer.flags & ts.NodeFlags.BlockScoped) === 0)
                throw notUnrollable("The loop variable is a var, which all iterations share.");
            variable = initializer.declarations[0];
            keyword = (initializer.flags & ts.NodeFlags.Const) !== 0 ? "const" : "let";
            const source = loop.expression;
            if (!ts.isArrayLiteralExpression(source) || !source.elements.every(isImmutableLiteral)) {
                throw notUnrollable(
                    "The loop does not iterate an array literal of number, string, boolean, or null literals.",
                    source,
                );
            }
            if (workspaceMentionsPatchedIteration(workspace)) {
                throw new Refusal(
                    "iteration-may-be-patched",
                    "The workspace mentions a prototype or an iterator, which could change how an array is iterated.",
                    source,
                );
            }
            values = source.elements.map((element) => element.getText(sourceFile));
        } else {
            const counted = countedValues(loop, sourceFile);
            if (!counted)
                throw notUnrollable(
                    "The loop is not a counting loop over integer literals with a literal bound and step.",
                );
            variable = counted.variable;
            keyword = "let";
            values = counted.values;
        }
        if (values.length === 0 || values.length > maximumIterations) {
            throw notUnrollable(`The loop runs ${values.length} times; only 1 to ${maximumIterations} are unrolled.`);
        }
        const name = (variable.name as ts.Identifier).text;
        checkBody(body, loop, name, analysis.checker, variable, notUnrollable);
        const typeText = analysis.checker.typeToString(analysis.checker.getTypeAtLocation(variable.name));
        const type = ts.isForOfStatement(loop) ? widened(analysis.checker, variable) : "number";
        typeText;

        const ind = lineIndentation(text, loop.getStart(sourceFile));
        const newline = newlineOf(text);
        const statements = body.statements;
        let copies = "";
        if (statements.length === 0) throw notUnrollable("The loop body is empty.");
        const first = statements[0];
        const bodyStart = lineStartOf(text, first.getStart(sourceFile));
        const bodyText = text.slice(bodyStart, statements.at(-1)!.end);
        if (
            hasComment(text.slice(body.getStart(sourceFile) + 1, bodyStart)) ||
            hasComment(text.slice(statements.at(-1)!.end, body.end))
        ) {
            throw new Refusal("comment-would-be-lost", "A comment next to the loop braces would be deleted.", body);
        }
        const bodyIndentation = lineIndentation(text, first.getStart(sourceFile));
        const unit = bodyIndentation.startsWith(ind) ? bodyIndentation.slice(ind.length) : "    ";
        for (const value of values) {
            copies += `${ind}{${newline}${bodyIndentation}${keyword} ${name}: ${type} = ${value};${newline}${bodyText}${newline}${ind}}${newline}`;
        }
        unit;
        const start = lineStartOf(text, loop.getStart(sourceFile));
        const afterEnd = text.indexOf("\n", loop.end);
        const trailing = text.slice(loop.end, afterEnd === -1 ? text.length : afterEnd);
        if (trailing.trim() !== "" || text.slice(start, loop.getStart(sourceFile)).trim() !== "") {
            throw notUnrollable("The loop shares its line with other code.");
        }
        const edits: TextEdit[] = [
            { fileName, start, end: afterEnd === -1 ? text.length : afterEnd + 1, newText: copies },
        ];
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) =>
                occurrence.fileName === fileName &&
                occurrence.position >= loop.getStart(sourceFile) &&
                occurrence.position < loop.end
                    ? "(unchecked)"
                    : undefined,
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Unroll Loop${enclosingPhrase("in", loop)}`,
                "Unroll Loop",
                trailerFor(workspace, "unroll-loop", fileName, request.position),
            ),
        );
    });
}

function lineStartOf(text: string, position: number) {
    return text.lastIndexOf("\n", position - 1) + 1;
}

function isImmutableLiteral(node: ts.Expression): boolean {
    if (ts.isPrefixUnaryExpression(node))
        return node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand);
    return (
        ts.isNumericLiteral(node) ||
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        node.kind === ts.SyntaxKind.TrueKeyword ||
        node.kind === ts.SyntaxKind.FalseKeyword ||
        node.kind === ts.SyntaxKind.NullKeyword
    );
}

/** The type of the loop variable, written as a type annotation: a primitive or a union of primitives. */
function widened(checker: ts.TypeChecker, variable: ts.VariableDeclaration): string {
    const type = checker.getTypeAtLocation(variable.name);
    const text = checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);
    if (!/^(number|string|boolean|null)( \| (number|string|boolean|null))*$/.test(text)) {
        throw new Refusal(
            "type-not-nameable",
            `The loop variable's type ${text} can't be written as a simple annotation.`,
            variable,
        );
    }
    return text;
}

/** Changing how arrays are iterated takes a prototype, of arrays or of their iterators, or the iterator symbol. */
function workspaceMentionsPatchedIteration(workspace: Workspace): boolean {
    for (const text of workspace.files.values()) if (/prototype|__proto__|\biterator\b/i.test(text)) return true;
    return false;
}

function countedValues(
    loop: ts.ForStatement,
    sourceFile: ts.SourceFile,
): { variable: ts.VariableDeclaration; values: string[] } | undefined {
    const initializer = loop.initializer;
    if (!initializer || !ts.isVariableDeclarationList(initializer) || initializer.declarations.length !== 1)
        return undefined;
    if ((initializer.flags & ts.NodeFlags.Let) === 0) return undefined;
    const variable = initializer.declarations[0];
    if (!ts.isIdentifier(variable.name) || !variable.initializer) return undefined;
    const name = variable.name.text;
    const start = integerOf(variable.initializer);
    const condition = loop.condition;
    if (
        start === undefined ||
        !condition ||
        !ts.isBinaryExpression(condition) ||
        !ts.isIdentifier(condition.left) ||
        condition.left.text !== name
    )
        return undefined;
    const bound = integerOf(condition.right);
    if (bound === undefined) return undefined;
    const incrementor = loop.incrementor;
    let step: number | undefined;
    if (
        incrementor &&
        ts.isPostfixUnaryExpression(incrementor) &&
        ts.isIdentifier(incrementor.operand) &&
        incrementor.operand.text === name
    ) {
        step = incrementor.operator === ts.SyntaxKind.PlusPlusToken ? 1 : -1;
    } else if (
        incrementor &&
        ts.isPrefixUnaryExpression(incrementor) &&
        ts.isIdentifier(incrementor.operand) &&
        incrementor.operand.text === name
    ) {
        if (incrementor.operator === ts.SyntaxKind.PlusPlusToken) step = 1;
        else if (incrementor.operator === ts.SyntaxKind.MinusMinusToken) step = -1;
    } else if (
        incrementor &&
        ts.isBinaryExpression(incrementor) &&
        ts.isIdentifier(incrementor.left) &&
        incrementor.left.text === name
    ) {
        const amount = integerOf(incrementor.right);
        if (amount !== undefined && amount > 0) {
            if (incrementor.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken) step = amount;
            if (incrementor.operatorToken.kind === ts.SyntaxKind.MinusEqualsToken) step = -amount;
        }
    }
    if (step === undefined) return undefined;
    const operator = condition.operatorToken.kind;
    const values: string[] = [];
    for (let value = start; values.length <= maximumIterations; value += step) {
        const holds =
            (operator === ts.SyntaxKind.LessThanToken && value < bound) ||
            (operator === ts.SyntaxKind.LessThanEqualsToken && value <= bound) ||
            (operator === ts.SyntaxKind.GreaterThanToken && value > bound) ||
            (operator === ts.SyntaxKind.GreaterThanEqualsToken && value >= bound);
        if (
            ![
                ts.SyntaxKind.LessThanToken,
                ts.SyntaxKind.LessThanEqualsToken,
                ts.SyntaxKind.GreaterThanToken,
                ts.SyntaxKind.GreaterThanEqualsToken,
            ].includes(operator)
        )
            return undefined;
        if (!holds) break;
        values.push(String(value));
    }
    sourceFile;
    return { variable, values };
}

function integerOf(node: ts.Expression): number | undefined {
    if (ts.isNumericLiteral(node) && /^\d+$/.test(node.text)) return Number(node.text);
    if (
        ts.isPrefixUnaryExpression(node) &&
        node.operator === ts.SyntaxKind.MinusToken &&
        ts.isNumericLiteral(node.operand) &&
        /^\d+$/.test(node.operand.text)
    ) {
        return -Number(node.operand.text);
    }
    return undefined;
}

function checkBody(
    body: ts.Block,
    loop: ts.Node,
    name: string,
    checker: ts.TypeChecker,
    variable: ts.VariableDeclaration,
    notUnrollable: (why: string, node?: ts.Node) => Refusal,
) {
    const visit = (node: ts.Node, nestedLoop: boolean, nestedSwitch: boolean) => {
        if (ts.isBreakStatement(node) || ts.isContinueStatement(node)) {
            const targetsLoop =
                node.label !== undefined || (ts.isContinueStatement(node) ? !nestedLoop : !nestedLoop && !nestedSwitch);
            if (targetsLoop)
                throw new Refusal(
                    "non-local-control-flow",
                    "A break or continue leaves or restarts the loop, which unrolled copies can't do.",
                    node,
                );
        }
        if (isRuntimeFunction(node) || ts.isClassLike(node)) {
            // break and continue can't cross a function, but nested functions can still capture the variable
            nestedLoop = true;
            nestedSwitch = true;
        }
        if (ts.isIterationStatement(node, false)) nestedLoop = true;
        if (ts.isSwitchStatement(node)) nestedSwitch = true;
        if (
            ts.isVariableDeclaration(node) &&
            ts.isIdentifier(node.name) &&
            node.name.text === name &&
            node !== variable
        ) {
            const list = node.parent;
            if (
                ts.isVariableDeclarationList(list) &&
                ts.isVariableStatement(list.parent) &&
                list.parent.parent === body
            ) {
                throw notUnrollable(
                    "The body declares a name equal to the loop variable, which the copies would put in one scope.",
                    node,
                );
            }
        }
        if (
            ts.isIdentifier(node) &&
            node.text === name &&
            checker.getSymbolAtLocation(node) === checker.getSymbolAtLocation(variable.name)
        ) {
            if (isAssignmentTarget(node)) throw notUnrollable("The body assigns the loop variable.", node);
        }
        if (ts.isLabeledStatement(node)) throw notUnrollable("The body has a labeled statement.", node);
        ts.forEachChild(node, (child) => {
            visit(child, nestedLoop, nestedSwitch);
        });
    };
    visit(body, false, false);
    forEachDescendant(body, () => {});
    loop;
}
