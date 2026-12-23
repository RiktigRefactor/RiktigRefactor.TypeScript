import ts from "typescript";
import { commitMessage, enclosingPhrase } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { isStable } from "./expressionSupport.js";
import { hasComment, offsetOfCursor, refusingWith, trailerFor } from "./cursorSupport.js";
import { analyze, findReferences, movedRange, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { enclosingRuntimeFunction, findDirectEval } from "./semantics.js";
import { identifierAt } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface RemoveDeadAssignmentRequest {
    file: string;
    position: Position;
}

export function removeDeadAssignment(workspace: Workspace, request: RemoveDeadAssignmentRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notDead = (why: string) => new Refusal("not-a-dead-assignment", why, identifier);
        if (!identifier || !ts.isIdentifier(identifier)) throw notDead("The cursor is not on a variable.");
        const parent = identifier.parent;
        let statement: ts.Statement;
        let value: ts.Expression;
        let isDeclaration = false;
        if (ts.isVariableDeclaration(parent) && parent.name === identifier) {
            const list = parent.parent;
            if (
                !ts.isVariableDeclarationList(list) ||
                list.declarations.length !== 1 ||
                !ts.isVariableStatement(list.parent)
            ) {
                throw notDead("The variable is not the only one declared by its statement.");
            }
            if (!parent.initializer || (parent.type === undefined && false))
                throw notDead("The declaration has no value.");
            statement = list.parent;
            value = parent.initializer;
            isDeclaration = true;
            if (list.parent.modifiers?.length) throw notDead("The variable is exported or ambient.");
        } else if (
            ts.isBinaryExpression(parent) &&
            parent.left === identifier &&
            parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            ts.isExpressionStatement(parent.parent)
        ) {
            statement = parent.parent;
            value = parent.right;
        } else {
            throw notDead(
                "The cursor is not on the name of a declaration with a value, or the target of an assignment statement.",
            );
        }
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const declaration = symbol?.valueDeclaration;
        if (!symbol || !declaration || !ts.isVariableDeclaration(declaration)) {
            throw notDead("The name is not a local variable.");
        }
        const container = enclosingRuntimeFunction(declaration);
        if (!container) throw notDead("The variable is not local to a function.");
        if (!(
            ts.isBlock(statement.parent) ||
            ts.isSourceFile(statement.parent) ||
            ts.isCaseClause(statement.parent) ||
            ts.isDefaultClause(statement.parent)
        )) {
            throw notDead(
                "The statement is not directly in a block, so deleting it would change the enclosing statement.",
            );
        }
        const references = findReferences(analysis, workspace, declaration).filter(
            (reference) => reference !== identifier,
        );
        for (const reference of references) {
            const write = reference.parent;
            const isPlainAssignmentStatement =
                ts.isBinaryExpression(write) &&
                write.left === reference &&
                write.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
                ts.isExpressionStatement(write.parent);
            if (!isPlainAssignmentStatement) {
                throw new Refusal(
                    "binding-is-used",
                    "The variable is read, or changed in a way that reads it, so the assignment is not dead.",
                    reference,
                );
            }
            if (enclosingRuntimeFunction(reference) !== container) {
                throw new Refusal("binding-is-used", "The variable is used by a nested function.", reference);
            }
        }
        if (isDeclaration && references.length > 0) {
            throw new Refusal(
                "binding-is-used",
                "The variable is assigned elsewhere, which would lose its declaration; remove those assignments first.",
                references[0],
            );
        }
        if (!isEffectFree(analysis, workspace, value)) {
            throw new Refusal(
                "value-has-effects",
                "Evaluating the value might have an effect, throw, or depend on state.",
                value,
            );
        }
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can read variables by name.");
        }
        const leading = text.slice(statement.getFullStart(), statement.getStart(sourceFile));
        const lineEnd = text.indexOf("\n", statement.end);
        const trailing = text.slice(statement.end, lineEnd === -1 ? text.length : lineEnd);
        if (
            hasComment(leading) ||
            hasComment(trailing) ||
            hasComment(text.slice(statement.getStart(sourceFile), statement.end).replace(value.getText(sourceFile), ""))
        ) {
            throw new Refusal("comment-would-be-lost", "The statement has a comment that would be deleted.", statement);
        }
        if (hasComment(value.getText(sourceFile))) {
            throw new Refusal("comment-would-be-lost", "The value has a comment that would be deleted.", value);
        }
        const range = movedRange(sourceFile, statement);
        const edits: TextEdit[] = [{ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" }];
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) =>
                occurrence.fileName === fileName &&
                occurrence.position >= range.deleteStart &&
                occurrence.position < range.deleteEnd
                    ? "(unchecked)"
                    : undefined,
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Remove Dead Assignment \`${declaration.name.getText()}\`${enclosingPhrase("in", declaration)}`,
                "Remove Dead Assignment",
                trailerFor(workspace, "remove-dead-assignment", fileName, request.position),
            ),
        );
    });
}

/** True when evaluating the expression has no effect and can't throw: stable values and literals of them. */
function isEffectFree(analysis: ReturnType<typeof analyze>, workspace: Workspace, expression: ts.Expression): boolean {
    if (ts.isArrayLiteralExpression(expression)) {
        return expression.elements.every(
            (element) =>
                !ts.isSpreadElement(element) &&
                !ts.isOmittedExpression(element) &&
                isEffectFree(analysis, workspace, element),
        );
    }
    if (ts.isObjectLiteralExpression(expression)) {
        return expression.properties.every(
            (property) =>
                ts.isPropertyAssignment(property) &&
                !ts.isComputedPropertyName(property.name) &&
                isEffectFree(analysis, workspace, property.initializer),
        );
    }
    return isStable(analysis, workspace, expression);
}
