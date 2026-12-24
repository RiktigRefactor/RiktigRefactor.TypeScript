import ts from "typescript";
import { commitMessage, enclosingPhrase } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { lineIndentation } from "./expressionSupport.js";
import {
    enclosingNode,
    hasComment,
    offsetOfCursor,
    refusingWith,
    removeIndentationEdits,
    trailerFor,
} from "./cursorSupport.js";
import { analyze, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { isRuntimeFunction } from "./semantics.js";
import type { Workspace } from "./workspace.js";

export interface IntroduceGuardClauseRequest {
    file: string;
    position: Position;
}

export function introduceGuardClause(workspace: Workspace, request: IntroduceGuardClauseRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const ifStatement = enclosingNode(sourceFile, offset, ts.isIfStatement);
        const noForm = (why: string) => new Refusal("no-guard-form", why, ifStatement);
        if (!ifStatement) throw noForm("The cursor is not on an if statement.");
        if (
            offset > ifStatement.thenStatement.getStart(sourceFile) &&
            !(
                ifStatement.elseStatement &&
                offset >=
                    ifStatement
                        .getChildren(sourceFile)
                        .find((child) => child.kind === ts.SyntaxKind.ElseKeyword)!
                        .getStart(sourceFile) &&
                offset < ifStatement.elseStatement.getStart(sourceFile)
            )
        ) {
            throw noForm("Put the cursor on the if header.");
        }
        const parent = ifStatement.parent;
        if (!ts.isBlock(parent)) throw noForm("The if statement is not directly in a block.");
        const edits: TextEdit[] = [];
        const ind = lineIndentation(text, ifStatement.getStart(sourceFile));
        const condition = ifStatement.expression;
        if (hasComment(text.slice(ifStatement.getStart(sourceFile), ifStatement.thenStatement.getStart(sourceFile)))) {
            throw new Refusal(
                "comment-would-be-lost",
                "The condition has a comment that a rewrite could misplace.",
                ifStatement,
            );
        }

        if (!ifStatement.elseStatement) {
            // The if is the last statement of a function or loop body: invert it and leave early.
            const jump = jumpForLastStatement(parent, ifStatement);
            if (!jump)
                throw noForm("The if statement is not the last statement of a function or loop body, and has no else.");
            const thenStatement = ifStatement.thenStatement;
            if (!ts.isBlock(thenStatement) || thenStatement.statements.length === 0) {
                throw noForm("The if branch must be a block with statements.");
            }
            const first = thenStatement.statements[0];
            const last = thenStatement.statements.at(-1)!;
            if (
                hasComment(text.slice(thenStatement.getStart(sourceFile) + 1, first.getStart(sourceFile))) ||
                hasComment(text.slice(last.end, thenStatement.end))
            ) {
                throw new Refusal(
                    "comment-would-be-lost",
                    "A comment next to the braces would be deleted.",
                    thenStatement,
                );
            }
            const contentIndentation = lineIndentation(text, first.getStart(sourceFile));
            if (!contentIndentation.startsWith(ind) || contentIndentation === ind)
                throw noForm("The block is not indented one level.");
            const unit = contentIndentation.slice(ind.length);
            edits.push(...negate(condition, sourceFile, fileName));
            const newline = text.includes("\r\n") ? "\r\n" : "\n";
            edits.push({
                fileName,
                start: thenStatement.getStart(sourceFile) + 1,
                end: first.getStart(sourceFile),
                newText: `${newline}${contentIndentation}${jump};${newline}${ind}}${newline}${ind}`,
            });
            edits.push({ fileName, start: last.end, end: thenStatement.end, newText: "" });
            edits.push(...removeIndentationEdits(fileName, sourceFile, first.getStart(sourceFile), last.end, unit));
        } else {
            const thenStatement = ifStatement.thenStatement;
            const elseStatement = ifStatement.elseStatement;
            if (!endsWithJump(thenStatement)) {
                throw noForm(
                    "The if branch does not end with return, throw, break, or continue, and the if is not the last statement.",
                );
            }
            const elseKeyword = ifStatement
                .getChildren(sourceFile)
                .find((child) => child.kind === ts.SyntaxKind.ElseKeyword)!;
            const between = text.slice(thenStatement.end, elseKeyword.getStart(sourceFile));
            if (hasComment(between))
                throw new Refusal("comment-would-be-lost", "A comment before else would be deleted.", ifStatement);
            if (ts.isIfStatement(elseStatement)) {
                edits.push({
                    fileName,
                    start: thenStatement.end,
                    end: elseStatement.getStart(sourceFile),
                    newText: `${text.includes("\r\n") ? "\r\n" : "\n"}${ind}`,
                });
            } else if (ts.isBlock(elseStatement) && elseStatement.statements.length > 0) {
                const first = elseStatement.statements[0];
                const last = elseStatement.statements.at(-1)!;
                if (
                    hasComment(text.slice(elseStatement.getStart(sourceFile) + 1, first.getStart(sourceFile))) ||
                    hasComment(text.slice(last.end, elseStatement.end))
                ) {
                    throw new Refusal(
                        "comment-would-be-lost",
                        "A comment next to the else braces would be deleted.",
                        elseStatement,
                    );
                }
                const contentIndentation = lineIndentation(text, first.getStart(sourceFile));
                if (!contentIndentation.startsWith(ind) || contentIndentation === ind)
                    throw noForm("The else block is not indented one level.");
                const unit = contentIndentation.slice(ind.length);
                edits.push({
                    fileName,
                    start: thenStatement.end,
                    end: first.getStart(sourceFile),
                    newText: `${text.includes("\r\n") ? "\r\n" : "\n"}${ind}`,
                });
                edits.push({ fileName, start: last.end, end: elseStatement.end, newText: "" });
                edits.push(...removeIndentationEdits(fileName, sourceFile, first.getStart(sourceFile), last.end, unit));
            } else {
                throw noForm("The else branch is not a block with statements or an else if.");
            }
        }
        const changed = edits.filter((edit) => edit.end > edit.start);
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) =>
                changed.some(
                    (edit) =>
                        occurrence.fileName === fileName &&
                        occurrence.position >= edit.start &&
                        occurrence.position < edit.end &&
                        edit.newText.trim() !== "",
                )
                    ? "(unchecked)"
                    : undefined,
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Introduce Guard Clause${enclosingPhrase("in", ifStatement)}`,
                "Introduce Guard Clause",
                trailerFor(workspace, "introduce-guard-clause", fileName, request.position),
            ),
        );
    });
}

function endsWithJump(statement: ts.Statement): boolean {
    const last = ts.isBlock(statement) ? statement.statements.at(-1) : statement;
    return (
        last !== undefined &&
        (ts.isReturnStatement(last) ||
            ts.isThrowStatement(last) ||
            ts.isBreakStatement(last) ||
            ts.isContinueStatement(last))
    );
}

/** The jump that leaves early when the if is the last statement of the function or loop body that holds it. */
function jumpForLastStatement(block: ts.Block, ifStatement: ts.IfStatement): string | undefined {
    if (block.statements.at(-1) !== ifStatement) return undefined;
    const owner = block.parent;
    if (ts.isIterationStatement(owner, false) && owner.statement === block) return "continue";
    if (
        isRuntimeFunction(owner) &&
        !ts.isClassStaticBlockDeclaration(owner) &&
        (owner as ts.FunctionLikeDeclaration).body === block
    )
        return "return";
    return undefined;
}

/** Edits that turn the condition into its negation: remove a leading !, or wrap it as !(...). */
function negate(condition: ts.Expression, sourceFile: ts.SourceFile, fileName: string): TextEdit[] {
    const start = condition.getStart(sourceFile);
    if (ts.isPrefixUnaryExpression(condition) && condition.operator === ts.SyntaxKind.ExclamationToken) {
        return [{ fileName, start, end: condition.operand.getStart(sourceFile), newText: "" }];
    }
    const isSimple =
        ts.isIdentifier(condition) ||
        ts.isCallExpression(condition) ||
        ts.isPropertyAccessExpression(condition) ||
        ts.isElementAccessExpression(condition) ||
        ts.isParenthesizedExpression(condition) ||
        condition.kind === ts.SyntaxKind.ThisKeyword;
    if (isSimple) return [{ fileName, start, end: start, newText: "!" }];
    return [
        { fileName, start, end: start, newText: "!(" },
        { fileName, start: condition.end, end: condition.end, newText: ")" },
    ];
}
