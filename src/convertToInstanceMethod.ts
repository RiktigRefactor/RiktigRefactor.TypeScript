import ts from "typescript";
import { commitMessage, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { lineIndentation, newlineOf } from "./expressionSupport.js";
import { hasComment, offsetOfCursor, refusingWith, trailerFor } from "./cursorSupport.js";
import {
    analyze,
    findReferences,
    mayBeNamed,
    movedRange,
    Refusal,
    successResult,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { checkIsInstanceOf } from "./receivers.js";
import { isAssignmentTarget, findDirectEval, runtimeProtocolNames } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import { visibleOutsideWarnings } from "./visibility.js";
import type { Workspace } from "./workspace.js";

export interface ConvertToInstanceMethodRequest {
    file: string;
    /** The cursor is on the function's name, in its declaration or at a call. */
    position: Position;
    /** The first parameter, which becomes the receiver. Only the first parameter can be the receiver. */
    receiver: string;
}

export function convertToInstanceMethod(workspace: Workspace, request: ConvertToInstanceMethodRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notConvertible = (why: string, node?: ts.Node) => new Refusal("not-convertible", why, node ?? identifier);
        if (!identifier || !ts.isIdentifier(identifier)) throw notConvertible("The cursor is not on a name.");
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const func = symbol?.valueDeclaration;
        if (
            !symbol ||
            !func ||
            !ts.isFunctionDeclaration(func) ||
            !func.body ||
            !func.name ||
            func.getSourceFile() !== sourceFile
        ) {
            throw notConvertible("The name is not a function declaration with a body in this file.");
        }
        if ((symbol.declarations ?? []).length !== 1)
            throw notConvertible("The function has overloads or merged declarations.");
        if (!ts.isSourceFile(func.parent)) throw notConvertible("The function is not at the top level of the file.");
        if (func.modifiers?.some((modifier) => modifier.kind !== ts.SyntaxKind.AsyncKeyword) || func.asteriskToken) {
            throw notConvertible("An exported, ambient, or generator function is not converted.");
        }
        const receiver = func.parameters[0];
        if (!receiver || !ts.isIdentifier(receiver.name) || receiver.name.text !== request.receiver) {
            throw notConvertible("Only the first parameter can be the receiver.", func.name);
        }
        if (
            receiver.dotDotDotToken ||
            receiver.questionToken ||
            receiver.initializer ||
            !receiver.type ||
            !ts.isTypeReferenceNode(receiver.type) ||
            receiver.type.typeArguments
        ) {
            throw notConvertible("The receiver's type is not a plain class name.", receiver);
        }
        const classSymbol = analysis.checker.getSymbolAtLocation(receiver.type.typeName);
        const classDeclaration = classSymbol?.declarations?.find(ts.isClassDeclaration);
        if (
            !classDeclaration?.name ||
            classDeclaration.getSourceFile() !== sourceFile ||
            !ts.isSourceFile(classDeclaration.parent)
        ) {
            throw notConvertible(
                "The receiver's type is not a class declared at the top level of this file.",
                receiver.type,
            );
        }
        if (classDeclaration.typeParameters?.length)
            throw new Refusal("generic-class", "The class has type parameters.", classDeclaration.name);
        if (func.typeParameters) throw notConvertible("A generic function is not converted.", func.name);
        const methodName = func.name.text;
        if (runtimeProtocolNames.has(methodName)) {
            throw new Refusal(
                "runtime-protocol-name",
                `The runtime or a library may call \`${methodName}\` on an object by name.`,
                func.name,
            );
        }
        checkNameIsFree(analysis.program, workspace, methodName, func.name);
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see names as text.");
        }
        const receiverSymbol = analysis.checker.getSymbolAtLocation(receiver.name)!;
        let bodyProblem: Refusal | undefined;
        const receiverUses: ts.Identifier[] = [];
        const bodyVisit = (node: ts.Node, boundary: boolean) => {
            if (bodyProblem) return;
            if (node.kind === ts.SyntaxKind.ThisKeyword && !boundary)
                bodyProblem = notConvertible("The body uses this, which would mean the receiver.", node);
            if (node.kind === ts.SyntaxKind.SuperKeyword || ts.isMetaProperty(node))
                bodyProblem = notConvertible("The body uses super or new.target.", node);
            if (ts.isIdentifier(node) && node.text === "arguments")
                bodyProblem = new Refusal("arguments-in-body", "The body uses arguments.", node);
            const nodeSymbol =
                ts.isIdentifier(node) && ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
                    ? analysis.checker.getShorthandAssignmentValueSymbol(node.parent)
                    : ts.isIdentifier(node)
                      ? analysis.checker.getSymbolAtLocation(node)
                      : undefined;
            if (ts.isIdentifier(node) && nodeSymbol === receiverSymbol && node !== receiver.name) {
                if (boundary)
                    bodyProblem = notConvertible(
                        "The receiver is used in a nested function or class, where this would mean something else.",
                        node,
                    );
                else if (isAssignmentTarget(node)) bodyProblem = notConvertible("The body assigns the receiver.", node);
                else if (ts.isTypeQueryNode(node.parent) || node.parent.kind === ts.SyntaxKind.TypeQuery)
                    bodyProblem = notConvertible("The receiver is used in a type query.", node);
                else receiverUses.push(node);
            }
            const nextBoundary =
                boundary ||
                ((ts.isFunctionExpression(node) ||
                    ts.isFunctionDeclaration(node) ||
                    ts.isMethodDeclaration(node) ||
                    ts.isClassLike(node) ||
                    ts.isAccessor(node) ||
                    ts.isConstructorDeclaration(node)) &&
                    node !== func);
            ts.forEachChild(node, (child) => {
                bodyVisit(child, nextBoundary);
            });
        };
        bodyVisit(func.body, false);
        if (bodyProblem) throw bodyProblem;
        if (hasComment(text.slice(receiver.getFullStart(), receiver.end))) {
            throw new Refusal(
                "comment-would-be-lost",
                "The receiver parameter has a comment that would be deleted.",
                receiver,
            );
        }

        const references = findReferences(analysis, workspace, func);
        const edits: TextEdit[] = [];
        for (const reference of references) {
            const call = reference.parent;
            if (
                !ts.isCallExpression(call) ||
                call.expression !== reference ||
                call.questionDotToken ||
                call.typeArguments
            ) {
                throw new Refusal(
                    "method-used-as-value",
                    "The function is used other than by a plain call.",
                    reference,
                );
            }
            const receiverArgument = call.arguments[0];
            if (!receiverArgument || ts.isSpreadElement(receiverArgument) || call.arguments.some(ts.isSpreadElement)) {
                throw new Refusal(
                    "argument-not-same-literal",
                    "A call has no receiver argument or spreads its arguments.",
                    call,
                );
            }
            if (reference.getSourceFile() !== sourceFile)
                throw new Refusal("method-used-as-value", "The function is used in another file.", reference);
            checkIsInstanceOf(analysis, workspace, receiverArgument, classDeclaration);
            const needsParentheses = !(
                ts.isIdentifier(receiverArgument) ||
                receiverArgument.kind === ts.SyntaxKind.ThisKeyword ||
                ts.isCallExpression(receiverArgument) ||
                ts.isPropertyAccessExpression(receiverArgument) ||
                ts.isElementAccessExpression(receiverArgument) ||
                ts.isParenthesizedExpression(receiverArgument) ||
                (ts.isNewExpression(receiverArgument) && receiverArgument.arguments !== undefined)
            );
            const receiverStart = receiverArgument.getStart(sourceFile);
            if (hasComment(text.slice(call.getStart(sourceFile), receiverStart))) {
                throw new Refusal("comment-would-be-lost", "A comment before the receiver would be deleted.", call);
            }
            edits.push({
                fileName,
                start: call.getStart(sourceFile),
                end: receiverStart,
                newText: needsParentheses ? "(" : "",
            });
            const afterReceiver =
                call.arguments.length > 1 ? call.arguments[1].getStart(sourceFile) : call.arguments.end;
            if (hasComment(text.slice(receiverArgument.end, afterReceiver))) {
                throw new Refusal("comment-would-be-lost", "A comment after the receiver would be deleted.", call);
            }
            edits.push({
                fileName,
                start: receiverArgument.end,
                end: afterReceiver,
                newText: `${needsParentheses ? ")" : ""}.${methodName}(`,
            });
        }

        // The method: the function without its keyword and first parameter, with the receiver written as this.
        const bodyStart = func.body.getStart(sourceFile);
        const replacements = receiverUses.map((use) => ({
            start: use.getStart(sourceFile),
            end: use.end,
            newText: use.parent && ts.isShorthandPropertyAssignment(use.parent) ? `${use.text}: this` : "this",
        }));
        const literalRanges: [number, number][] = [];
        forEachDescendant(sourceFile, (node) => {
            if (
                ts.isStringLiteral(node) ||
                ts.isNoSubstitutionTemplateLiteral(node) ||
                ts.isTemplateLiteralToken(node) ||
                ts.isRegularExpressionLiteral(node)
            ) {
                literalRanges.push([node.getStart(sourceFile), node.end]);
            }
        });
        const classIndentation = lineIndentation(text, classDeclaration.getStart(sourceFile));
        const memberIndentation = classIndentation + "    ";
        const newline = newlineOf(text);
        const bodyText = rewrite(text, bodyStart, func.body.end, replacements, literalRanges, memberIndentation);
        const remainingParameters = func.parameters
            .slice(1)
            .map((parameter) => parameter.getText(sourceFile))
            .join(", ");
        const asyncPrefix = func.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)
            ? "async "
            : "";
        const returnType = func.type ? `: ${func.type.getText(sourceFile)}` : "";
        for (const parameter of func.parameters.slice(1)) {
            if (hasComment(text.slice(parameter.getFullStart(), parameter.end))) {
                throw new Refusal(
                    "comment-would-be-lost",
                    "A parameter has a comment that would be rewritten.",
                    parameter,
                );
            }
        }
        const methodText = `${asyncPrefix}${methodName}(${remainingParameters})${returnType} ${bodyText}`;
        const members = classDeclaration.members;
        if (members.length > 0) {
            const lastEnd = members[members.length - 1].end;
            edits.push({
                fileName,
                start: lastEnd,
                end: lastEnd,
                newText: `${newline}${newline}${memberIndentation}${methodText}`,
            });
        } else {
            const openBrace = text.indexOf("{", classDeclaration.name.end);
            edits.push({
                fileName,
                start: openBrace + 1,
                end: openBrace + 1,
                newText: `${newline}${memberIndentation}${methodText}${newline}${classIndentation}`,
            });
        }
        const range = movedRange(sourceFile, func);
        if (hasComment(text.slice(func.getFullStart(), func.getStart(sourceFile)))) {
            throw new Refusal("comment-would-be-lost", "A comment before the function would be deleted.", func);
        }
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" });

        const callPositions = new Set(references.map((reference) => reference.getStart(sourceFile)));
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence, candidate) => {
                if (candidate === symbol || candidate === receiverSymbol) return "(unchecked)";
                if (candidate.declarations?.some((declaration) => isInsideNode(declaration, func)))
                    return "(unchecked)";
                if (
                    occurrence.fileName === fileName &&
                    occurrence.position >= range.deleteStart &&
                    occurrence.position < range.deleteEnd
                )
                    return "(unchecked)";
                if (occurrence.fileName === fileName && callPositions.has(occurrence.position)) return "(unchecked)";
                return undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Make Instance \`${qualifiedName(func)}\` on \`${qualifiedName(classDeclaration)}\``,
                "Convert to Instance Method",
                trailerFor(workspace, "convert-to-instance-method", fileName, request.position),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [func], "a method in place of the function"),
        );
    });
}

function isInsideNode(node: ts.Node, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}

/** Applies the replacements to the text between start and end, and prefixes every line after the first, other than lines inside literals. */
function rewrite(
    text: string,
    start: number,
    end: number,
    replacements: { start: number; end: number; newText: string }[],
    literalRanges: [number, number][],
    prefix: string,
): string {
    const sorted = [...replacements].sort((a, b) => a.start - b.start);
    let result = "";
    let index = start;
    const copy = (from: number, to: number) => {
        for (let position = from; position < to; position++) {
            result += text[position];
            if (text[position] === "\n") {
                const next = position + 1;
                const insideLiteral = literalRanges.some(([from2, to2]) => next > from2 && next <= to2);
                const blank = text[next] === "\n" || text[next] === "\r";
                if (!insideLiteral && !blank && next < end) result += prefix;
            }
        }
    };
    for (const replacement of sorted) {
        copy(index, replacement.start);
        result += replacement.newText;
        index = replacement.end;
    }
    copy(index, end);
    return result;
}

function checkNameIsFree(program: ts.Program, workspace: Workspace, name: string, declarationName: ts.Node) {
    for (const fileName of workspace.files.keys()) {
        const sourceFile = program.getSourceFile(fileName);
        if (!sourceFile) continue;
        let found: ts.Node | undefined;
        forEachDescendant(sourceFile, (node) => {
            if (found) return;
            if (node === declarationName) return;
            const isMemberName =
                (ts.isMethodDeclaration(node) ||
                    ts.isPropertyDeclaration(node) ||
                    ts.isMethodSignature(node) ||
                    ts.isPropertySignature(node) ||
                    ts.isPropertyAssignment(node) ||
                    ts.isShorthandPropertyAssignment(node) ||
                    ts.isGetAccessor(node) ||
                    ts.isSetAccessor(node)) &&
                node.name !== undefined &&
                ts.isIdentifier(node.name) &&
                node.name.text === name;
            const isAccess = ts.isPropertyAccessExpression(node) && node.name.text === name;
            const isStringKey =
                ts.isElementAccessExpression(node) &&
                ts.isStringLiteralLike(node.argumentExpression) &&
                node.argumentExpression.text === name;
            const isComputedMemberName =
                ts.isClassElement(node) &&
                node.name !== undefined &&
                ts.isComputedPropertyName(node.name) &&
                mayBeNamed(program.getTypeChecker(), node.name, name);
            if (isMemberName || isComputedMemberName || isAccess || isStringKey) found = node;
        });
        if (found) {
            throw new Refusal(
                "conflicting-declaration",
                `Something named \`${name}\` is declared or accessed as a member, so the new method might clash or be confused with it.`,
                found,
            );
        }
    }
}
