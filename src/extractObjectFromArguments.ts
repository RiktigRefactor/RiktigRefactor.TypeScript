import ts from "typescript";
import { commitMessage, qualifiedName } from "./commitMessage.js";
import { type TextEdit } from "./edits.js";
import { lineIndentation, newlineOf, isReservedOrInvalidName } from "./expressionSupport.js";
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
import { isThisParameter, parametersWithArguments } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import { visibleOutsideWarnings } from "./visibility.js";
import type { Workspace } from "./workspace.js";

export interface ExtractObjectFromArgumentsRequest {
    file: string;
    /** The cursor is on the function's name, in its declaration or at a call. */
    position: Position;
    /** The names of the parameters to group; they must be next to each other. */
    parameters: string[];
    typeName: string;
}

export function extractObjectFromArguments(workspace: Workspace, request: ExtractObjectFromArgumentsRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notFunction = (why: string, node?: ts.Node) => new Refusal("not-a-function", why, node ?? identifier);
        if (!identifier || !ts.isIdentifier(identifier)) throw notFunction("The cursor is not on a name.");
        let symbol = analysis.checker.getSymbolAtLocation(identifier);
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = analysis.checker.getAliasedSymbol(symbol);
        const func = symbol?.valueDeclaration;
        if (!symbol || !func || !ts.isFunctionDeclaration(func) || !func.body || !func.name) {
            throw notFunction("The name is not a function declaration with a body.");
        }
        if ((symbol.declarations ?? []).length !== 1)
            throw notFunction("The function has overloads or merged declarations.");
        const funcFile = func.getSourceFile();
        if (!workspace.files.has(funcFile.fileName))
            throw notFunction("The function is declared outside the workspace.");
        if (isReservedOrInvalidName(request.typeName))
            throw new Refusal("invalid-identifier", `\`${request.typeName}\` is not a valid type name.`);
        if (request.parameters.length === 0)
            throw new Refusal("not-a-parameter", "Name at least one parameter to group.");
        const indices = request.parameters.map((name) =>
            func.parameters.findIndex((parameter) => ts.isIdentifier(parameter.name) && parameter.name.text === name),
        );
        if (indices.some((index) => index < 0))
            throw new Refusal(
                "not-a-parameter",
                "A named parameter is not a plain parameter of the function.",
                func.name,
            );
        const grouped = func.parameters.filter((_, index) => indices.includes(index));
        if (new Set(indices).size !== indices.length)
            throw new Refusal("not-a-parameter", "A parameter is named twice.", func.name);
        if (grouped.some(isThisParameter))
            throw new Refusal("not-a-parameter", "A `this` parameter has no argument.", func.name);
        const first = Math.min(...indices);
        const firstArgument = parametersWithArguments(func).indexOf(func.parameters[first]);
        const last = Math.max(...indices);
        if (last - first + 1 !== grouped.length) {
            throw new Refusal(
                "not-a-parameter",
                "The parameters are not next to each other, so grouping them would reorder evaluation.",
                func.name,
            );
        }
        for (const parameter of grouped) {
            if (parameter.dotDotDotToken)
                throw new Refusal("not-a-parameter", "A rest parameter is not grouped.", parameter);
            if (
                hasComment(
                    text === funcFile.text
                        ? text.slice(parameter.getFullStart(), parameter.end)
                        : parameter.getFullText(),
                )
            ) {
                throw new Refusal(
                    "comment-would-be-lost",
                    "A parameter has a comment that would be deleted.",
                    parameter,
                );
            }
        }
        let usesArguments = false;
        forEachDescendant(func.body, (node) => {
            if (ts.isIdentifier(node) && node.text === "arguments") usesArguments = true;
        });
        if (usesArguments)
            throw new Refusal("arguments-in-body", "The body uses arguments, whose contents would change.", func.body);
        const takenByType = analysis.checker
            .getSymbolsInScope(
                func,
                ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Namespace | ts.SymbolFlags.Alias,
            )
            .some((candidate) => candidate.name === request.typeName);
        if (takenByType)
            throw new Refusal(
                "conflicting-declaration",
                `\`${request.typeName}\` is already declared where the type would be.`,
                func.name,
            );

        const members: string[] = [];
        const bindings: string[] = [];
        for (const parameter of grouped) {
            const name = (parameter.name as ts.Identifier).text;
            const type = parameter.type
                ? parameter.type.getText(funcFile)
                : analysis.checker.typeToString(
                      analysis.checker.getTypeAtLocation(parameter),
                      undefined,
                      ts.TypeFormatFlags.NoTruncation,
                  );
            if (type.includes("import(") || (/[{]/.test(type) && !parameter.type)) {
                throw new Refusal(
                    "type-not-nameable",
                    `The type of \`${name}\` can't be written as an annotation.`,
                    parameter,
                );
            }
            if (parameter.type) checkTypeIsModuleLevel(analysis.checker, parameter.type);
            const optional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
            members.push(`readonly ${name}${optional ? "?" : ""}: ${type}`);
            bindings.push(parameter.initializer ? `${name} = ${parameter.initializer.getText(funcFile)}` : name);
        }
        const references = findReferences(analysis, workspace, func);
        const edits: TextEdit[] = [];
        const names = grouped.map((parameter) => (parameter.name as ts.Identifier).text);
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
            const callFile = call.getSourceFile();
            const args = grouped.map((_, position) => call.arguments[firstArgument + position]);
            const present = args.filter((argument) => argument !== undefined) as ts.Expression[];
            if (present.length === 0) {
                throw new Refusal(
                    "not-a-parameter",
                    "A call leaves out every grouped argument; the new object would be needed.",
                    call,
                );
            }
            for (let position = 0; position < grouped.length; position++) {
                const parameter = grouped[position];
                if (args[position] === undefined && !(parameter.questionToken || parameter.initializer)) {
                    throw new Refusal("not-a-parameter", "A call leaves out a required argument.", call);
                }
            }
            const pieces = present.map((argument, position) => {
                const key = names[position];
                const isShorthand = ts.isIdentifier(argument) && argument.text === key;
                return { argument, key, isShorthand };
            });
            for (let position = 0; position < pieces.length; position++) {
                const piece = pieces[position];
                const startOfArgument = piece.argument.getStart(callFile);
                if (position === 0) {
                    edits.push({
                        fileName: callFile.fileName,
                        start: startOfArgument,
                        end: startOfArgument,
                        newText: piece.isShorthand ? "{ " : `{ ${piece.key}: `,
                    });
                } else {
                    const previous = pieces[position - 1].argument;
                    const separator = callFile.text.slice(previous.end, startOfArgument);
                    if (hasComment(separator))
                        throw new Refusal(
                            "comment-would-be-lost",
                            "A comment between arguments would be deleted.",
                            call,
                        );
                    edits.push({
                        fileName: callFile.fileName,
                        start: previous.end,
                        end: startOfArgument,
                        newText: piece.isShorthand ? ", " : `, ${piece.key}: `,
                    });
                }
            }
            const lastArgument = pieces.at(-1)!.argument;
            edits.push({ fileName: callFile.fileName, start: lastArgument.end, end: lastArgument.end, newText: " }" });
        }
        const parameterRange = { start: func.parameters[first].getStart(funcFile), end: func.parameters[last].end };
        if (hasComment(funcFile.text.slice(parameterRange.start, parameterRange.end))) {
            throw new Refusal(
                "comment-would-be-lost",
                "A comment among the grouped parameters would be deleted.",
                func.parameters[first],
            );
        }
        edits.push({
            fileName: funcFile.fileName,
            start: parameterRange.start,
            end: parameterRange.end,
            newText: `{ ${bindings.join(", ")} }: ${request.typeName}`,
        });
        const isExported = func.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
        const insertAt = func.getStart(funcFile, true);
        const newline = newlineOf(funcFile.text);
        const indentation = lineIndentation(funcFile.text, func.getStart(funcFile));
        edits.push({
            fileName: funcFile.fileName,
            start: insertAt,
            end: insertAt,
            newText: `${isExported ? "export " : ""}interface ${request.typeName} {${newline}${members.map((member) => `${indentation}    ${member};${newline}`).join("")}${indentation}}${newline}${newline}${indentation}`,
        });
        const parameterSymbols = new Set(
            grouped.map((parameter) => analysis.checker.getSymbolAtLocation(parameter.name)),
        );
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence, candidate) => {
                if (parameterSymbols.has(candidate)) return "(unchecked)";
                if (
                    occurrence.fileName === funcFile.fileName &&
                    occurrence.position >= parameterRange.start &&
                    occurrence.position < parameterRange.end
                )
                    return "(unchecked)";
                return undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Extract Object \`${request.typeName}\` from Arguments of \`${qualifiedName(func)}\``,
                "Extract Object from Arguments",
                trailerFor(workspace, "extract-object-from-arguments", fileName, request.position),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [func], "other parameters"),
        );
    });
}

function checkTypeIsModuleLevel(checker: ts.TypeChecker, type: ts.TypeNode) {
    const check = (node: ts.Node) => {
        if (ts.isIdentifier(node) && !(ts.isPropertySignature(node.parent) && node.parent.name === node)) {
            const symbol = checker.getSymbolAtLocation(node);
            for (const declaration of symbol?.declarations ?? []) {
                for (let current: ts.Node | undefined = declaration.parent; current; current = current.parent) {
                    if (ts.isSourceFile(current)) break;
                    if (ts.isFunctionLike(current) || ts.isBlock(current) || ts.isClassLike(current)) {
                        if (
                            ts.isTypeParameterDeclaration(declaration) ||
                            ts.isInterfaceDeclaration(declaration) ||
                            ts.isTypeAliasDeclaration(declaration) ||
                            ts.isClassDeclaration(declaration)
                        ) {
                            throw new Refusal(
                                "type-not-nameable",
                                `The type uses \`${node.text}\`, which is declared inside a function or class.`,
                                node,
                            );
                        }
                    }
                }
            }
        }
        ts.forEachChild(node, check);
    };
    check(type);
}
