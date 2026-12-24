import ts from "typescript";
import { commitMessage, enclosingPhrase } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { hasComment, offsetOfCursor, refusingWith, trailerFor } from "./cursorSupport.js";
import { analyze, findReferences, movedRange, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { enclosingRuntimeFunction, findArgumentsThatCanSee } from "./semantics.js";
import { identifierAt } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface ReturnFromEachBranchRequest {
    file: string;
    position: Position;
}

export function returnFromEachBranch(workspace: Workspace, request: ReturnFromEachBranchRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const shape = (why: string, node?: ts.Node) => new Refusal("not-a-branch-assignment", why, node ?? identifier);
        if (!identifier || !ts.isIdentifier(identifier)) throw shape("The cursor is not on a variable.");
        const { ifStatement, returnStatement } = locate(identifier, shape);
        const name = identifier.text;
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const declaration = symbol?.valueDeclaration;
        if (
            !symbol ||
            !declaration ||
            !(ts.isVariableDeclaration(declaration) || ts.isParameter(declaration)) ||
            !ts.isIdentifier(declaration.name)
        ) {
            throw shape("The name is not a local variable or parameter.");
        }
        const container = enclosingRuntimeFunction(ifStatement);
        if (!container || enclosingRuntimeFunction(declaration) !== container) {
            throw new Refusal(
                "variable-may-be-observed",
                "The variable is not a local variable of the function that contains the if statement.",
                identifier,
            );
        }
        for (const reference of findReferences(analysis, workspace, declaration)) {
            if (enclosingRuntimeFunction(reference) !== container) {
                throw new Refusal(
                    "variable-may-be-observed",
                    "A nested function uses the variable, and could read it after the assignment.",
                    reference,
                );
            }
        }
        const alias = findArgumentsThatCanSee(analysis.checker, symbol);
        if (alias) {
            throw new Refusal(
                "variable-may-be-observed",
                "The function uses `arguments`, which can alias the parameter and be read after the assignment.",
                alias,
            );
        }
        for (
            let ancestor: ts.Node | undefined = ifStatement.parent;
            ancestor && ancestor !== container;
            ancestor = ancestor.parent
        ) {
            if (ts.isTryStatement(ancestor) && ancestor.finallyBlock) {
                throw new Refusal(
                    "variable-may-be-observed",
                    "A finally block could read the variable after the assignment.",
                    ancestor,
                );
            }
            if (ts.isWithStatement(ancestor))
                throw new Refusal(
                    "variable-may-be-observed",
                    "A with statement can see the variable by name.",
                    ancestor,
                );
        }

        const edits: TextEdit[] = [];
        const assignmentIdentifiers: ts.Node[] = [];
        for (let branch: ts.Statement | undefined = ifStatement; branch;) {
            const current: ts.IfStatement = branch as ts.IfStatement;
            addBranch(current.thenStatement);
            const next: ts.Statement | undefined = current.elseStatement;
            if (!next)
                throw shape("The if chain has no else branch, so a path would not assign the variable.", current);
            if (ts.isIfStatement(next)) {
                branch = next;
                continue;
            }
            addBranch(next);
            branch = undefined;
        }

        function addBranch(branchStatement: ts.Statement) {
            const last = ts.isBlock(branchStatement) ? branchStatement.statements.at(-1) : branchStatement;
            if (
                !last ||
                !ts.isExpressionStatement(last) ||
                !ts.isBinaryExpression(last.expression) ||
                last.expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
                !ts.isIdentifier(last.expression.left) ||
                analysis.checker.getSymbolAtLocation(last.expression.left) !== symbol
            ) {
                throw shape(`A branch does not end with a plain assignment to ${name}.`, branchStatement);
            }
            const assignment = last.expression;
            assignmentIdentifiers.push(assignment.left);
            const prefixEnd = assignment.right.getStart(sourceFile);
            const isYield = ts.isYieldExpression(assignment.right);
            edits.push({
                fileName,
                start: last.getStart(sourceFile),
                end: prefixEnd,
                newText: isYield ? "return (" : "return ",
            });
            if (isYield) edits.push({ fileName, start: assignment.right.end, end: assignment.right.end, newText: ")" });
            if (hasComment(text.slice(last.getStart(sourceFile), prefixEnd))) {
                throw new Refusal("comment-would-be-lost", "A comment before the value would be deleted.", last);
            }
        }

        if (
            returnStatement.getText(sourceFile).replace(/\s+/g, "") !== `return${name};` &&
            returnStatement.getText(sourceFile).replace(/\s+/g, "") !== `return${name}`
        ) {
            throw shape("The statement after the if is not exactly return of the variable.", returnStatement);
        }
        if (
            hasComment(text.slice(returnStatement.getFullStart(), returnStatement.getStart(sourceFile))) ||
            hasComment(returnStatement.getText(sourceFile))
        ) {
            throw new Refusal(
                "comment-would-be-lost",
                "The return statement has a comment that would be deleted.",
                returnStatement,
            );
        }
        const range = movedRange(sourceFile, returnStatement);
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" });
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) => {
                const inReturn =
                    occurrence.fileName === fileName &&
                    occurrence.position >= range.deleteStart &&
                    occurrence.position < range.deleteEnd;
                const isAssignedName = assignmentIdentifiers.some(
                    (node) => node.getStart(sourceFile) === occurrence.position && occurrence.fileName === fileName,
                );
                return inReturn || isAssignedName ? "(unchecked)" : undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Return from Each Branch${enclosingPhrase("in", ifStatement)}`,
                "Return from Each Branch",
                trailerFor(workspace, "return-from-each-branch", fileName, request.position),
            ),
        );
    });
}

function locate(identifier: ts.Identifier, shape: (why: string, node?: ts.Node) => Refusal) {
    const parent = identifier.parent;
    let returnStatement: ts.Statement | undefined;
    let ifStatement: ts.IfStatement | undefined;
    if (ts.isReturnStatement(parent) && parent.expression === identifier) {
        const siblings = (parent.parent as ts.Block).statements;
        if (!siblings) throw shape("The return is not in a block.");
        const previous = siblings[siblings.indexOf(parent) - 1];
        if (!previous || !ts.isIfStatement(previous))
            throw shape("The statement before the return is not an if statement.");
        ifStatement = previous;
        returnStatement = parent;
    } else if (ts.isBinaryExpression(parent) && parent.left === identifier && ts.isExpressionStatement(parent.parent)) {
        let branch: ts.Node = parent.parent;
        if (ts.isBlock(branch.parent) && branch.parent.statements.at(-1) === branch) branch = branch.parent;
        let top = branch.parent;
        if (!top || !ts.isIfStatement(top))
            throw shape("The assignment is not at the end of a branch of an if statement.");
        while (top.parent && ts.isIfStatement(top.parent) && top.parent.elseStatement === top) top = top.parent;
        ifStatement = top as ts.IfStatement;
        const siblings = (ifStatement.parent as ts.Block).statements;
        if (!siblings) throw shape("The if statement is not in a block.");
        const next = siblings[siblings.indexOf(ifStatement) + 1];
        if (!next || !ts.isReturnStatement(next)) throw shape("The statement after the if is not a return.");
        returnStatement = next;
    } else {
        throw shape("The cursor is not on the variable of a return, or of an assignment ending a branch.");
    }
    if (!ts.isBlock(ifStatement.parent) && !ts.isSourceFile(ifStatement.parent))
        throw shape("The if statement is not directly in a block.");
    if (
        !ts.isReturnStatement(returnStatement) ||
        !returnStatement.expression ||
        !ts.isIdentifier(returnStatement.expression)
    ) {
        throw shape("The return after the if does not return a variable.");
    }
    return { ifStatement, returnStatement };
}
