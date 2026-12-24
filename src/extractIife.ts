import ts from "typescript";
import { commitMessage, enclosingPhrase } from "./commitMessage.js";
import { EditMap, locationOf, type TextEdit, toProtocolEdits } from "./edits.js";
import {
    checkIdentifierBindsTo,
    type ExtractedFunctionWording,
    type Extraction,
    ExtractionAnalysis,
    findNodeAt,
    isLowerPrecedenceThanAssignment,
    startsWhatNewConstructs,
    memberSymbolFlags,
    Refusal,
    selectedRange,
    type SelectionRequest,
    typeAsUsed,
} from "./extractionAnalysis.js";
import { findMovedExpressionTypeChange, withSortedUnions } from "./movedCodeTypes.js";
import type { Result } from "./protocol.js";
import { bugReportSuggestion, refuse, type VerificationProblem } from "./results.js";
import { findSignatureChange, tailReturnTypeText } from "./tailReturn.js";
import {
    collectBoundOccurrences,
    describeDiagnostic,
    findBindingChanges,
    findNewDiagnostics,
    unchecked,
} from "./verification.js";
import type { Workspace } from "./workspace.js";

export type ExtractIifeRequest = SelectionRequest;

export interface ExtractIifeOptions {
    /**
     * Skips every precondition, the write-back of assigned variables, and the verification.
     * Only the tests use it, to prove that edge cases can detect a wrong result.
     */
    naive?: boolean;
}

export function extractIife(
    workspace: Workspace,
    request: ExtractIifeRequest,
    options: ExtractIifeOptions = {},
): Result {
    const { fileName, text, start, end } = selectedRange(workspace, request);
    const program = workspace.createLanguageService().getProgram()!;
    const sourceFile = program.getSourceFile(fileName)!;
    const site = (node?: ts.Node) => {
        if (!node) return { fileName, start, end };
        return { fileName, start: node.getStart(sourceFile), end: node.end };
    };

    let plan: ExtractionPlan;
    try {
        const analysis = new ExtractionAnalysis(
            program,
            sourceFile,
            start,
            end,
            options.naive === true,
            arrowFunctionWording,
        );
        plan = buildPlan(analysis, analysis.analyze());
    } catch (error) {
        if (error instanceof Refusal)
            return refuse(workspace, error.code, error.message, site(error.node), error.suggestion);
        throw error;
    }

    const edits = plan.edits;
    if (options.naive) return successResult(workspace, fileName, start, end, plan);

    const editMap = new EditMap(edits);
    const changedText = editMap.apply(fileName, text);
    const extractedWorkspace = workspace.withChangedFiles(new Map([[fileName, changedText]]));
    const extractedProgram = extractedWorkspace.createLanguageService().getProgram()!;

    const newDiagnostics = findNewDiagnostics(workspace, extractedWorkspace, editMap);
    if (newDiagnostics.length > 0) {
        const annotationProblem = newDiagnostics.find((diagnostic) => plan.isInAnnotation(editMap, diagnostic));
        return refuse(
            workspace,
            annotationProblem ? "type-not-nameable" : "would-introduce-errors",
            `The extracted code would not compile: ${newDiagnostics.map(describeDiagnostic).join("; ")}`,
            site(),
        );
    }

    const typeChange = plan.findTypeChange(program, extractedProgram, editMap);
    if (typeChange) return refuse(workspace, "type-would-change", typeChange, site());

    const verificationProblem = plan.verify(program, extractedProgram, workspace, extractedWorkspace, editMap);
    if (verificationProblem) {
        if (typeof verificationProblem !== "string")
            return refuse(workspace, "binding-would-change", verificationProblem.conflict, site());
        return refuse(workspace, "internal-verification-failed", verificationProblem, site(), bugReportSuggestion);
    }
    return successResult(workspace, fileName, start, end, plan);
}

const arrowFunctionWording: ExtractedFunctionWording = {
    theFunction: "the arrow function",
    usesFunctionContext: (use) =>
        `The selection uses \`${use}\`, which the arrow function would take from the enclosing function.`,
};

function successResult(
    workspace: Workspace,
    fileName: string,
    start: number,
    end: number,
    plan: ExtractionPlan,
): Result {
    const location = locationOf(workspace, fileName, start, end);
    const range = `${location.start.line}:${location.start.column}-${location.end.line}:${location.end.column}`;
    return {
        status: "success",
        workspaceRoot: workspace.root,
        edits: toProtocolEdits(workspace, plan.edits),
        warnings: [],
        commit: commitMessage(
            `Extract IIFE${enclosingPhrase("in", plan.selected)}`,
            "Extract IIFE",
            `Refactor: extract-iife typescript ${location.file}:${range}`,
        ),
    };
}

interface ExtractionPlan {
    edits: TextEdit[];
    /** The first selected node, as it was before the edit. */
    selected: ts.Node;
    isInAnnotation(editMap: EditMap, diagnostic: ts.Diagnostic): boolean;
    /**
     * The selected expression's type must be the type of the call that replaces it.
     * After a selection that returns, the enclosing function and the moved expressions must keep their types.
     */
    findTypeChange(oldProgram: ts.Program, newProgram: ts.Program, editMap: EditMap): string | undefined;
    verify(
        oldProgram: ts.Program,
        newProgram: ts.Program,
        oldWorkspace: Workspace,
        newWorkspace: Workspace,
        editMap: EditMap,
    ): VerificationProblem | undefined;
}

function buildPlan(analysis: ExtractionAnalysis, extraction: Extraction): ExtractionPlan {
    const { selection, selectedNodes, parameters, tailReturn } = extraction;
    const fileName = analysis.sourceFile.fileName;
    // Nothing runs after a selection that returns, so nothing is passed back.
    let outputs: typeof parameters = [];
    if (!analysis.naive && !tailReturn) outputs = parameters.filter((parameter) => parameter.isWrittenInSelection);
    const needsSemicolon = !analysis.naive && analysis.startsStatementAfterUnterminatedLine(selectedNodes[0]);
    const outputNames = outputs.map((output) => output.name).join(", ");

    // Object destructuring, unlike array destructuring, doesn't run the iterator protocol.
    let callPrefix = "";
    let callSuffix = "";
    if (outputs.length > 0) {
        callPrefix = `({ ${outputNames} } = `;
        callSuffix = ")";
    }
    if (tailReturn && !tailReturn.isBareCall) callPrefix = "return ";
    else if (needsSemicolon) callPrefix = ";" + callPrefix;

    const parameterList = parameters.map((parameter) => `${parameter.name}: ${parameter.typeText}`).join(", ");
    const argumentList = parameters.map((parameter) => parameter.name).join(", ");
    let returnTypeText: string;
    if (selection.kind === "expression") returnTypeText = analysis.expressionReturnTypeText(selection.expression);
    else if (tailReturn) returnTypeText = tailReturnTypeText(analysis, tailReturn, selectedNodes[0]);
    else if (outputs.length === 0) returnTypeText = "void";
    else returnTypeText = `{ ${outputs.map((output) => `${output.name}: ${output.typeText}`).join("; ")} }`;

    const edits: TextEdit[] = [];
    let header: string;
    let footer: string;
    let callOffsetInHeader: number;
    if (selection.kind === "expression") {
        const needsParenthesizedBody =
            !analysis.naive &&
            (isLowerPrecedenceThanAssignment(selection.expression) || analysis.text[analysis.start] === "{");
        const isNewCallee = !analysis.naive && startsWhatNewConstructs(selection.expression);
        header = `${isNewCallee ? "(" : ""}((${parameterList}): ${returnTypeText} => ${needsParenthesizedBody ? "(" : ""}`;
        footer = `${needsParenthesizedBody ? ")" : ""})(${argumentList})${isNewCallee ? ")" : ""}`;
        if (!analysis.naive && analysis.nextTokenWouldContinueACallThatEndsTheStatement(selection.expression)) {
            footer += ";";
        }
        if (needsSemicolon) header = ";" + header;
        callOffsetInHeader = (needsSemicolon ? 1 : 0) + (isNewCallee ? 1 : 0);
        edits.push({ fileName, start: analysis.start, end: analysis.start, newText: header });
        edits.push({ fileName, start: analysis.end, end: analysis.end, newText: footer });
    } else {
        const indentation = analysis.lineIndentation(analysis.start);
        const unit = indentation.includes("\t") ? "\t" : "    ";
        header = `${callPrefix}((${parameterList}): ${returnTypeText} => {\n${indentation}${unit}`;
        callOffsetInHeader = callPrefix.length;
        const returnStatement = outputs.length > 0 ? `\n${indentation}${unit}return { ${outputNames} };` : "";
        footer = `${returnStatement}\n${indentation}})(${argumentList})${callSuffix};`;
        edits.push({ fileName, start: analysis.start, end: analysis.start, newText: header });
        for (const lineStart of analysis.indentableLineStarts()) {
            edits.push({ fileName, start: lineStart, end: lineStart, newText: unit });
        }
        edits.push({ fileName, start: analysis.end, end: analysis.end, newText: footer });
    }

    const headerText = header;
    const footerText = footer;
    const parameterOffsetsInHeader = new Map<ts.Symbol, number>();
    {
        let offset = callOffsetInHeader + 2;
        for (const parameter of parameters) {
            parameterOffsetsInHeader.set(parameter.symbol, offset);
            offset += `${parameter.name}: ${parameter.typeText}, `.length;
        }
    }
    const start = analysis.start;
    const end = analysis.end;
    const isInSelection = (position: number) => position >= start && position < end;

    return {
        edits,
        selected: selectedNodes[0],
        isInAnnotation(editMap, diagnostic) {
            if (diagnostic.file?.fileName !== fileName || diagnostic.start === undefined) return false;
            const origin = editMap.newToOld(fileName, diagnostic.start);
            return origin.isPureInsertion && origin.oldPosition === start;
        },
        findTypeChange(oldProgram, newProgram, editMap) {
            const oldChecker = oldProgram.getTypeChecker();
            if (tailReturn) {
                const newChecker = newProgram.getTypeChecker();
                const newSourceFile = newProgram.getSourceFile(fileName)!;
                const newStartOf = (node: ts.Node) => editMap.oldToNew(fileName, node.getStart(analysis.sourceFile));
                const newEndOf = (node: ts.Node) => editMap.oldToNew(fileName, node.end - 1) + 1;
                const declaration = tailReturn.enclosingFunction;
                const signatureChange = findSignatureChange(
                    { checker: oldChecker, declaration },
                    {
                        checker: newChecker,
                        sourceFile: newSourceFile,
                        start: newStartOf(declaration),
                        end: newEndOf(declaration),
                    },
                );
                if (signatureChange) return signatureChange;
                const difference = findMovedExpressionTypeChange(
                    { checker: oldChecker, sourceFile: analysis.sourceFile, selectedNodes },
                    {
                        checker: newChecker,
                        sourceFile: newSourceFile,
                        bodyStart: editMap.oldToNew(fileName, start),
                        bodyEnd: editMap.oldToNew(fileName, end) - footerText.length,
                    },
                    newStartOf,
                    newEndOf,
                    withSortedUnions,
                );
                if (!difference) return undefined;
                const { expression, oldType, newType = "none" } = difference;
                return `\`${expression}\` has type \`${oldType}\`, but in the arrow function it would have type \`${newType}\`.`;
            }
            if (selection.kind !== "expression") return undefined;
            const oldExpression = findNodeAt(oldProgram.getSourceFile(fileName)!, start, end) as ts.Expression;
            const oldType = oldChecker.typeToString(typeAsUsed(oldChecker, oldExpression));
            const newSourceFile = newProgram.getSourceFile(fileName)!;
            const callStart = editMap.oldToNew(fileName, start) - headerText.length + callOffsetInHeader;
            const callEnd =
                editMap.oldToNew(fileName, end) -
                footerText.length +
                footerText.lastIndexOf(`(${argumentList})`) +
                argumentList.length +
                2;
            const call = findNodeAt(newSourceFile, callStart, callEnd);
            if (!call) return "The call that replaces the expression was not found.";
            const newChecker = newProgram.getTypeChecker();
            const newType = newChecker.typeToString(newChecker.getTypeAtLocation(call));
            if (oldType === newType) return undefined;
            return `The expression has type \`${oldType}\`, but the call that replaces it would have type \`${newType}\`.`;
        },
        verify(oldProgram, newProgram, oldWorkspace, newWorkspace, editMap) {
            const newStart = editMap.oldToNew(fileName, start);
            const headerStart = newStart - headerText.length;
            const footerStart = editMap.oldToNew(fileName, end) - footerText.length;
            const parameterKey = (symbol: ts.Symbol) =>
                `${fileName}#${headerStart + parameterOffsetsInHeader.get(symbol)!}#1`;
            const changes = findBindingChanges(
                collectBoundOccurrences(oldProgram, oldWorkspace),
                newProgram,
                newWorkspace,
                editMap,
                (occurrence, symbol) => {
                    if (symbol.flags & memberSymbolFlags) return unchecked;
                    if (occurrence.fileName !== fileName) return undefined;
                    const inside = isInSelection(occurrence.position);
                    if (inside && parameterOffsetsInHeader.has(symbol)) return parameterKey(symbol);
                    return undefined;
                },
            );
            if (changes.length > 0) {
                const change = changes[0];
                return {
                    conflict: `After extracting, \`${change.name}\` would bind to a different declaration (expected ${change.expected}, found ${change.actual.join(", ") || "nothing"}).`,
                };
            }
            const newChecker = newProgram.getTypeChecker();
            const newSourceFile = newProgram.getSourceFile(fileName)!;
            const argumentsStart = footerStart + footerText.lastIndexOf(`(${argumentList})`) + 1;
            let offset = argumentsStart;
            for (const parameter of parameters) {
                const problem = checkIdentifierBindsTo(newChecker, newSourceFile, offset, parameter, editMap);
                if (problem) return { conflict: problem };
                offset += `${parameter.name}, `.length;
            }
            return undefined;
        },
    };
}
