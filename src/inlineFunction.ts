import ts from "typescript";
import { commitMessage, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { lineIndentation, newlineOf, statementEvaluatingExactlyOnceInOrder } from "./expressionSupport.js";
import { hasComment, offsetOfCursor, refusingWith, trailerFor } from "./cursorSupport.js";
import { analyze, Refusal, successResult, verifyEdits } from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { findDirectEval, isRuntimeFunction } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface InlineFunctionRequest {
    file: string;
    /** The cursor is on the name of a call of the function; only that call is inlined. */
    position: Position;
}

export function inlineFunction(workspace: Workspace, request: InlineFunctionRequest): Result {
    const { fileName, text, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const notInlinable = (why: string, node?: ts.Node) => new Refusal("not-inlinable", why, node ?? identifier);
        const call = identifier?.parent;
        if (
            !identifier ||
            !call ||
            !ts.isCallExpression(call) ||
            call.expression !== identifier ||
            call.questionDotToken
        ) {
            throw notInlinable("The cursor is not on the name of a plain call.");
        }
        const symbol = analysis.checker.getSymbolAtLocation(identifier);
        const func = symbol?.valueDeclaration;
        if (!symbol || !func || !ts.isFunctionDeclaration(func) || !func.body || !func.name) {
            throw notInlinable("The callee is not a function declaration with a body.");
        }
        if ((symbol.declarations ?? []).length !== 1)
            throw notInlinable("The function has overloads or merged declarations.");
        if (func.getSourceFile() !== sourceFile) throw notInlinable("The function is declared in another file.");
        if (func.asteriskToken || func.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)) {
            throw notInlinable("An async or generator function is not inlined.");
        }
        if (func.typeParameters) throw notInlinable("A generic function is not inlined.");
        if (call.typeArguments) throw notInlinable("The call has type arguments.");
        if (call.arguments.some(ts.isSpreadElement) || call.arguments.length !== func.parameters.length) {
            throw notInlinable("The call's arguments don't match the parameters one to one.");
        }
        for (const parameter of func.parameters) {
            if (
                !ts.isIdentifier(parameter.name) ||
                parameter.dotDotDotToken ||
                parameter.questionToken ||
                parameter.initializer
            ) {
                throw notInlinable("A parameter is not a plain required parameter.", parameter);
            }
        }
        const statements = func.body.statements;
        const returnStatement = statements.at(-1);
        if (!returnStatement || !ts.isReturnStatement(returnStatement) || !returnStatement.expression) {
            throw notInlinable("The body does not end with a return of a value.", func.body);
        }
        const localNames = new Set<string>(func.parameters.map((parameter) => (parameter.name as ts.Identifier).text));
        const bodyStatements = statements.slice(0, -1);
        if (ts.isExpressionStatement(statements[0]) && ts.isStringLiteral(statements[0].expression)) {
            throw notInlinable(
                'The body starts with a directive such as "use strict", which would mean nothing at the call.',
                statements[0],
            );
        }
        for (const statement of bodyStatements) {
            if (
                !ts.isVariableStatement(statement) ||
                (statement.declarationList.flags & ts.NodeFlags.BlockScoped) === 0 ||
                statement.modifiers?.length
            ) {
                if (ts.isExpressionStatement(statement)) continue;
                throw notInlinable(
                    "The body has a statement other than const, let, and expression statements before its return.",
                    statement,
                );
            }
            for (const declaration of statement.declarationList.declarations) {
                if (!ts.isIdentifier(declaration.name)) throw notInlinable("A local is destructured.", declaration);
                localNames.add(declaration.name.text);
            }
        }
        let problem: Refusal | undefined;
        forEachDescendant(func.body, (node) => {
            if (problem) return;
            if (ts.isReturnStatement(node) && node !== returnStatement)
                problem = notInlinable("The body has an early return.", node);
            else if (isRuntimeFunction(node) || ts.isClassLike(node))
                problem = notInlinable(
                    "The body creates a function or class that would capture the caller's variables.",
                    node,
                );
            else if (
                node.kind === ts.SyntaxKind.ThisKeyword ||
                node.kind === ts.SyntaxKind.SuperKeyword ||
                ts.isMetaProperty(node)
            )
                problem = notInlinable("The body uses this, super, or new.target.", node);
            else if (ts.isAwaitExpression(node) || ts.isYieldExpression(node))
                problem = notInlinable("The body awaits or yields.", node);
            else if (
                ts.isIdentifier(node) &&
                (node.text === "arguments" ||
                    (node.text === func.name!.text && analysis.checker.getSymbolAtLocation(node) === symbol))
            ) {
                problem = notInlinable("The body uses arguments or calls the function itself.", node);
            } else if (ts.isIdentifier(node) && node.text === "eval")
                problem = new Refusal("direct-eval", "The body calls eval.", node);
        });
        if (problem) throw problem;
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see locals by name.");
        }

        const statement = statementEvaluatingExactlyOnceInOrder(analysis, workspace, call);
        const inScope = analysis.checker.getSymbolsInScope(
            statement,
            ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Namespace | ts.SymbolFlags.Alias,
        );
        for (const name of localNames) {
            if (inScope.some((candidate) => candidate.name === name)) {
                throw new Refusal(
                    "conflicting-declaration",
                    `\`${name}\` is already declared where the call is, so the inlined local would clash.`,
                    call,
                );
            }
        }
        const bodyIdentifiers: ts.Identifier[] = [];
        forEachDescendant(func, (node) => {
            if (ts.isIdentifier(node)) bodyIdentifiers.push(node);
        });
        for (const node of bodyIdentifiers) {
            const parent = node.parent;
            if (ts.isPropertyAccessExpression(parent) && parent.name === node) continue;
            if (ts.isPropertyAssignment(parent) && parent.name === node) continue;
            if (node === func.name) continue;
            const target = analysis.checker.getSymbolAtLocation(node);
            if (!target || localNames.has(node.text)) continue;
            const visible = inScope.find((candidate) => candidate.name === node.text);
            const resolved =
                visible && visible.flags & ts.SymbolFlags.Alias ? analysis.checker.getAliasedSymbol(visible) : visible;
            const targetResolved =
                target.flags & ts.SymbolFlags.Alias ? analysis.checker.getAliasedSymbol(target) : target;
            const sameSymbol =
                resolved &&
                analysis.checker.getExportSymbolOfSymbol(resolved) ===
                    analysis.checker.getExportSymbolOfSymbol(targetResolved);
            const isOwnParameterType = isInside(target.declarations?.[0], func);
            if (!sameSymbol && !isOwnParameterType) {
                throw new Refusal(
                    "binding-would-change",
                    `At the call, \`${node.text}\` would mean something else than in the function.`,
                    call,
                );
            }
        }
        const indentation = lineIndentation(text, statement.getStart(sourceFile));
        const newline = newlineOf(text);
        const lines: string[] = [];
        func.parameters.forEach((parameter, index) => {
            const argument = call.arguments[index];
            const annotation = parameter.type ? `: ${parameter.type.getText(sourceFile)}` : "";
            lines.push(
                `const ${(parameter.name as ts.Identifier).text}${annotation} = ${argument.getText(sourceFile)};`,
            );
        });
        if (bodyStatements.length > 0) {
            const first = bodyStatements[0];
            const bodyIndentation = lineIndentation(text, first.getStart(sourceFile));
            const bodyText = text.slice(first.getStart(sourceFile), bodyStatements.at(-1)!.end);
            if (
                hasComment(bodyText) ||
                hasComment(text.slice(func.body.getStart(sourceFile) + 1, first.getStart(sourceFile)))
            ) {
                throw new Refusal(
                    "comment-would-be-lost",
                    "The body has a comment that inlining would misplace.",
                    func.body,
                );
            }
            const shifted = bodyText
                .split("\n")
                .map((line, index) =>
                    index === 0
                        ? line
                        : line.startsWith(bodyIndentation)
                          ? indentation + line.slice(bodyIndentation.length)
                          : line,
                );
            lines.push(shifted.join("\n"));
        }
        const returned = returnStatement.expression;
        if (hasComment(text.slice(returnStatement.getStart(sourceFile), returned.getStart(sourceFile)))) {
            throw new Refusal("comment-would-be-lost", "A comment in the return would be deleted.", returnStatement);
        }
        const needsParentheses = !(
            ts.isIdentifier(returned) ||
            ts.isStringLiteral(returned) ||
            ts.isParenthesizedExpression(returned) ||
            ts.isArrayLiteralExpression(returned) ||
            ((ts.isCallExpression(returned) ||
                ts.isPropertyAccessExpression(returned) ||
                ts.isElementAccessExpression(returned)) &&
                !containsOptionalChain(returned))
        );
        const returnedText = returned.getText(sourceFile);
        const statementStart = statement.getStart(sourceFile);
        const edits: TextEdit[] = [
            {
                fileName,
                start: statementStart,
                end: statementStart,
                newText: lines.map((line) => line + newline + indentation).join(""),
            },
            {
                fileName,
                start: call.getStart(sourceFile),
                end: call.end,
                newText: needsParentheses ? `(${returnedText})` : returnedText,
            },
        ];
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) =>
                occurrence.fileName === fileName &&
                occurrence.position >= call.getStart(sourceFile) &&
                occurrence.position < call.end
                    ? "(unchecked)"
                    : undefined,
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Inline Function \`${qualifiedName(func)}\``,
                "Inline Function",
                trailerFor(workspace, "inline-function", fileName, request.position),
            ),
        );
    });
}

function containsOptionalChain(node: ts.Expression): boolean {
    for (let current: ts.Node = node; ;) {
        if ((current.flags & ts.NodeFlags.OptionalChain) !== 0) return true;
        if (
            ts.isCallExpression(current) ||
            ts.isPropertyAccessExpression(current) ||
            ts.isElementAccessExpression(current) ||
            ts.isNonNullExpression(current)
        ) {
            current = current.expression;
            continue;
        }
        return false;
    }
}

function isInside(node: ts.Node | undefined, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}
