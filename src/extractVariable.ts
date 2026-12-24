import ts from "typescript";
import { isUsedByEmittedCode } from "./emittedNames.js";
import { commitMessage, commitTrailer, enclosingPhrase } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import {
    expressionSpanning,
    isReservedOrInvalidName,
    lineIndentation,
    newlineOf,
    offsetsOfRange,
    type RangeRequest,
    statementEvaluatingExactlyOnceInOrder,
} from "./expressionSupport.js";
import { findNodeAt } from "./extractionAnalysis.js";
import { analyze, Refusal, refusalResult, successResult, verifyEdits } from "./methodSupport.js";
import type { Result } from "./protocol.js";
import { findDirectEval, isAssignmentTarget, skipParenthesesDownward, skipParenthesesUpward } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface ExtractVariableRequest extends RangeRequest {
    newName: string;
}

export function extractVariable(workspace: Workspace, request: ExtractVariableRequest): Result {
    const { fileName, text, start, end } = offsetsOfRange(workspace, request);
    const analysis = analyze(workspace);
    try {
        const selection = expressionSpanning(analysis, fileName, text, start, end);
        if (!selection) throw new Refusal("invalid-selection", "The selection is not exactly one expression.");
        const sourceFile = selection.getSourceFile();
        checkSelectionIsValue(analysis.checker, selection);
        if (isReservedOrInvalidName(request.newName)) {
            throw new Refusal("invalid-identifier", `\`${request.newName}\` is not a valid variable name.`);
        }
        const statement = statementEvaluatingExactlyOnceInOrder(analysis, workspace, selection);
        const eval_ = findDirectEval(analysis.program, workspace, new Set([fileName]));
        if (eval_)
            throw new Refusal("direct-eval", "The file calls eval directly, which can see local variables by name.");
        const inScope = analysis.checker
            .getSymbolsInScope(
                selection,
                ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Namespace | ts.SymbolFlags.Alias,
            )
            .some((symbol) => symbol.name === request.newName);
        if (inScope) {
            throw new Refusal(
                "conflicting-declaration",
                `\`${request.newName}\` is already declared where the variable would be.`,
                selection,
            );
        }
        if (isUsedByEmittedCode(analysis.program, sourceFile, request.newName)) {
            throw new Refusal(
                "runtime-protocol-name",
                `\`${request.newName}\` is a name that the module system or the compiler's emitted code uses.`,
            );
        }
        const newline = newlineOf(text);
        const statementStart = statement.getStart(sourceFile);
        const indentation = lineIndentation(text, statementStart);
        const declarationStart = "const ";
        const edits: TextEdit[] = [
            {
                fileName,
                start: statementStart,
                end: statementStart,
                newText: `${declarationStart}${request.newName} = ${selectionText(text, selection, sourceFile)};${newline}${indentation}`,
            },
            { fileName, start: selection.getStart(sourceFile), end: selection.end, newText: request.newName },
        ];
        const originalType = analysis.checker.typeToString(analysis.checker.getTypeAtLocation(selection));
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) => {
                if (
                    occurrence.fileName === fileName &&
                    occurrence.position >= selection.getStart(sourceFile) &&
                    occurrence.position < selection.end
                ) {
                    return "(unchecked)";
                }
                return undefined;
            },
        });
        if (refusal) return refusal;
        const typeRefusal = checkVariableHasSameType(
            workspace,
            edits,
            fileName,
            { start: statementStart + declarationStart.length, length: request.newName.length },
            originalType,
        );
        if (typeRefusal) return typeRefusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Extract Variable \`${request.newName}\`${enclosingPhrase("in", selection)}`,
                "Extract Variable",
                commitTrailer(workspace, "extract-variable", request),
            ),
        );
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
}

function selectionText(text: string, selection: ts.Expression, sourceFile: ts.SourceFile) {
    return text.slice(selection.getStart(sourceFile), selection.end);
}

function checkSelectionIsValue(checker: ts.TypeChecker, selection: ts.Expression) {
    const parent = selection.parent;
    const isName =
        ((ts.isPropertyAccessExpression(parent) ||
            ts.isPropertyAssignment(parent) ||
            ts.isShorthandPropertyAssignment(parent) ||
            ts.isBindingElement(parent) ||
            ts.isParameter(parent) ||
            ts.isVariableDeclaration(parent)) &&
            (parent as ts.NamedDeclaration).name === selection) ||
        (ts.isPropertyAccessExpression(parent) && parent.name === selection);
    if (isName)
        throw new Refusal(
            "invalid-selection",
            "The selection is a name, not an expression that has a value.",
            selection,
        );
    if (
        ts.isExpressionWithTypeArguments(parent) ||
        ts.isDecorator(parent) ||
        ts.isEnumMember(parent) ||
        ts.isJsxOpeningLikeElement(parent) ||
        ts.isExternalModuleReference(parent)
    ) {
        throw new Refusal("invalid-selection", "The selection is in a place that can't hold a variable.", selection);
    }
    for (let node: ts.Node | undefined = selection; node; node = node.parent) {
        if (
            ts.isTypeNode(node) ||
            ts.isEnumDeclaration(node) ||
            ts.isDecorator(node) ||
            ts.isWithStatement(node) ||
            ts.isJsxElement(node) ||
            ts.isJsxSelfClosingElement(node)
        ) {
            throw new Refusal(
                "invalid-selection",
                "The selection is inside a type, an enum, a decorator, or JSX.",
                selection,
            );
        }
    }
    if (isAssignmentTarget(selection) || ts.isDeleteExpression(parent)) {
        throw new Refusal("selection-is-reference", "The expression is used as a reference, not a value.", selection);
    }
    if (ts.isIdentifier(selection) && !checker.getSymbolAtLocation(selection)) {
        throw new Refusal("invalid-selection", "The name does not resolve to a declaration.", selection);
    }
    // Parentheses and type assertions keep a name a reference, so `typeof (name)` doesn't throw either.
    const operandOf = skipParenthesesUpward(selection).parent;
    if (ts.isTypeOfExpression(operandOf) && ts.isIdentifier(skipParenthesesDownward(selection))) {
        throw new Refusal(
            "invalid-selection",
            "`typeof name` is safe for undeclared names, a variable would not be.",
            selection,
        );
    }
    forEachDescendant(selection, () => {});
}

function checkVariableHasSameType(
    workspace: Workspace,
    edits: TextEdit[],
    fileName: string,
    nameOfVariable: ts.TextSpan,
    originalType: string,
): Result | undefined {
    const text = workspace.files.get(fileName)!;
    let changed = text;
    for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
        changed = changed.slice(0, edit.start) + edit.newText + changed.slice(edit.end);
    }
    const newWorkspace = workspace.withChangedFiles(new Map([[fileName, changed]]));
    const program = newWorkspace.createLanguageService().getProgram()!;
    const checker = program.getTypeChecker();
    const sourceFile = program.getSourceFile(fileName)!;
    const name = findNodeAt(sourceFile, nameOfVariable.start, ts.textSpanEnd(nameOfVariable))!;
    const newType = checker.typeToString(checker.getTypeAtLocation(name));
    if (newType !== originalType) {
        return {
            status: "refused",
            workspaceRoot: workspace.root,
            reasons: [
                {
                    code: "type-would-change",
                    message: `The expression has type ${originalType}, but the variable would have type ${newType}.`,
                },
            ],
        };
    }
    return undefined;
}
