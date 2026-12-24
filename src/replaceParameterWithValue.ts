import ts from "typescript";
import { commitMessage, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { lineIndentation, newlineOf } from "./expressionSupport.js";
import {
    hasComment,
    isImportOrExportName,
    isReadOfParameterCount,
    offsetOfCursor,
    refusingWith,
    trailerFor,
} from "./cursorSupport.js";
import { analyze, findReferences, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { identifierAt, forEachDescendant } from "./syntax.js";
import { isThisParameter, parametersWithArguments } from "./semantics.js";
import { visibleOutsideWarnings } from "./visibility.js";
import type { Workspace } from "./workspace.js";

export interface ReplaceParameterWithValueRequest {
    file: string;
    position: Position;
}

export function replaceParameterWithValue(workspace: Workspace, request: ReplaceParameterWithValueRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notParameter = (why: string, node?: ts.Node) => new Refusal("not-a-parameter", why, node ?? identifier);
        if (!identifier || !ts.isIdentifier(identifier)) throw notParameter("The cursor is not on a name.");
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const parameter = symbol?.valueDeclaration;
        if (!symbol || !parameter || !ts.isParameter(parameter) || !ts.isIdentifier(parameter.name)) {
            throw notParameter("The name is not a plain parameter.");
        }
        const func = parameter.parent;
        if (!ts.isFunctionDeclaration(func) || !func.body || !func.name) {
            throw notParameter("The parameter is not of a function declaration with a body.", parameter);
        }
        if (parameter.dotDotDotToken || parameter.questionToken || parameter.initializer) {
            throw notParameter("A rest, optional, or defaulted parameter is not replaced.", parameter);
        }
        const functionSymbol = analysis.checker.getSymbolAtLocation(func.name)!;
        if ((functionSymbol.declarations ?? []).length !== 1)
            throw notParameter("The function has overloads or merged declarations.", func.name);
        if (isThisParameter(parameter)) throw notParameter("A `this` parameter has no argument.", parameter);
        const index = func.parameters.indexOf(parameter);
        const argumentIndex = parametersWithArguments(func).indexOf(parameter);
        let usesArguments = false;
        forEachDescendant(func.body, (node) => {
            if (ts.isIdentifier(node) && node.text === "arguments") usesArguments = true;
        });
        if (usesArguments)
            throw new Refusal("arguments-in-body", "The body uses arguments, whose contents would change.", func.body);
        for (const later of func.parameters.slice(index + 1)) {
            let readsIt = false;
            forEachDescendant(later, (node) => {
                if (ts.isIdentifier(node) && analysis.checker.getSymbolAtLocation(node) === symbol) readsIt = true;
            });
            if (readsIt) throw notParameter("A later parameter's default reads this parameter.", later);
        }

        const references = findReferences(analysis, workspace, func);
        if (references.length === 0)
            throw notParameter(
                "The function is never called, so there is no value to replace the parameter with.",
                func.name,
            );
        const edits: TextEdit[] = [];
        let value: ts.Expression | undefined;
        for (const reference of references) {
            if (isImportOrExportName(reference) || isReadOfParameterCount(reference)) continue;
            const call = reference.parent;
            if (!ts.isCallExpression(call) || call.expression !== reference || call.questionDotToken) {
                throw new Refusal(
                    "method-used-as-value",
                    "The function is used other than by a plain call.",
                    reference,
                );
            }
            if (call.arguments.some(ts.isSpreadElement))
                throw new Refusal("argument-not-same-literal", "A call spreads its arguments.", call);
            const argument = call.arguments[argumentIndex];
            if (!argument) throw new Refusal("argument-not-same-literal", "A call leaves out the argument.", call);
            if (!isImmutableLiteral(argument))
                throw new Refusal(
                    "argument-not-same-literal",
                    "An argument is not a number, string, boolean, or null literal.",
                    argument,
                );
            if (value && !sameLiteral(value, argument))
                throw new Refusal("argument-not-same-literal", "The calls do not all pass the same literal.", argument);
            value ??= argument;
            const callFile = argument.getSourceFile();
            edits.push(removeListItem(callFile, call.arguments, argumentIndex));
        }
        edits.push(removeListItem(sourceFile, func.parameters, index));

        const literalText = value!.getText(value!.getSourceFile());
        const annotation = parameter.type ? `: ${parameter.type.getText(sourceFile)}` : "";
        if (hasComment(text.slice(parameter.getStart(sourceFile), parameter.end))) {
            throw new Refusal("comment-would-be-lost", "The parameter has a comment that would be deleted.", parameter);
        }
        const body = func.body;
        const newline = newlineOf(text);
        let insertAt = body.getStart(sourceFile) + 1;
        let bodyIndentation = lineIndentation(text, func.getStart(sourceFile)) + "    ";
        const statements = body.statements;
        let afterDirectives = 0;
        while (
            afterDirectives < statements.length &&
            ts.isExpressionStatement(statements[afterDirectives]) &&
            ts.isStringLiteral((statements[afterDirectives] as ts.ExpressionStatement).expression)
        ) {
            afterDirectives++;
        }
        const declarationText = `let ${parameter.name.text}${annotation} = ${literalText};`;
        if (statements.length > afterDirectives) {
            const next = statements[afterDirectives];
            insertAt = next.getStart(sourceFile, true);
            bodyIndentation = lineIndentation(text, next.getStart(sourceFile));
            edits.push({
                fileName,
                start: insertAt,
                end: insertAt,
                newText: `${declarationText}${newline}${bodyIndentation}`,
            });
        } else if (afterDirectives > 0) {
            insertAt = statements.at(-1)!.end;
            edits.push({
                fileName,
                start: insertAt,
                end: insertAt,
                newText: `${newline}${bodyIndentation}${declarationText}`,
            });
        } else {
            const closingBraceOnOwnLine =
                /^[ \t]*$/.test(text.slice(text.lastIndexOf("\n", body.end - 1) + 1, body.end - 1)) &&
                text.slice(body.getStart(sourceFile) + 1, body.end - 1).includes("\n");
            const functionIndentation = lineIndentation(text, func.getStart(sourceFile));
            edits.push({
                fileName,
                start: insertAt,
                end: insertAt,
                newText: `${newline}${bodyIndentation}${declarationText}${closingBraceOnOwnLine ? "" : newline + functionIndentation}`,
            });
        }
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (_occurrence, candidate) => (candidate === symbol ? "(unchecked)" : undefined),
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Replace Parameter \`${parameter.name.text}\` of \`${qualifiedName(func)}\` with Value`,
                "Replace Parameter with Value",
                trailerFor(workspace, "replace-parameter-with-value", fileName, request.position),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [func], "one parameter fewer"),
        );
    });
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

function sameLiteral(a: ts.Expression, b: ts.Expression): boolean {
    if (a.kind !== b.kind) return false;
    if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) return a.text === (b as ts.StringLiteral).text;
    if (ts.isNumericLiteral(a))
        return Number(a.text) === Number((b as ts.NumericLiteral).text) && a.text === (b as ts.NumericLiteral).text;
    if (ts.isPrefixUnaryExpression(a)) return sameLiteral(a.operand, (b as ts.PrefixUnaryExpression).operand);
    return true;
}

function removeListItem(sourceFile: ts.SourceFile, items: ts.NodeArray<ts.Node>, index: number): TextEdit {
    const item = items[index];
    const text = sourceFile.text;
    if (items.length === 1)
        return { fileName: sourceFile.fileName, start: item.getStart(sourceFile), end: item.end, newText: "" };
    if (index < items.length - 1) {
        const next = items[index + 1];
        if (hasComment(text.slice(item.end, next.getStart(sourceFile))))
            throw new Refusal("comment-would-be-lost", "A comment between items would be deleted.", item);
        return {
            fileName: sourceFile.fileName,
            start: item.getStart(sourceFile),
            end: next.getStart(sourceFile),
            newText: "",
        };
    }
    const previous = items[index - 1];
    if (hasComment(text.slice(previous.end, item.getStart(sourceFile))))
        throw new Refusal("comment-would-be-lost", "A comment between items would be deleted.", item);
    return { fileName: sourceFile.fileName, start: previous.end, end: item.end, newText: "" };
}
