import ts from "typescript";
import { commitMessage, commitTrailer, qualifiedName } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import { isReservedOrInvalidName, newlineOf } from "./expressionSupport.js";
import { offsetOfCursor, refusingWith } from "./cursorSupport.js";
import {
    analyze,
    checkIsNotUsedByEmittedCode,
    findReferences,
    movedRange,
    reindent,
    Refusal,
    successResult,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { findDirectEval } from "./semantics.js";
import { forEachDescendant, identifierAt } from "./syntax.js";
import type { Workspace } from "./workspace.js";

export interface MoveToModuleLevelRequest {
    file: string;
    position: Position;
}

export function moveToModuleLevel(workspace: Workspace, request: MoveToModuleLevelRequest): Result {
    const { fileName, offset } = offsetOfCursor(workspace, request.file, request.position);
    const analysis = analyze(workspace);
    return refusingWith(workspace, () => {
        const sourceFile = analysis.program.getSourceFile(fileName)!;
        const identifier = identifierAt(sourceFile, offset);
        const declaration = identifier?.parent;
        if (
            !identifier ||
            !declaration ||
            !ts.isFunctionDeclaration(declaration) ||
            declaration.name !== identifier ||
            !declaration.body
        ) {
            throw new Refusal(
                "not-a-nested-function",
                "The cursor is not on the name of a function declaration with a body.",
                identifier,
            );
        }
        if (ts.isSourceFile(declaration.parent) || ts.isModuleBlock(declaration.parent)) {
            throw new Refusal("not-a-nested-function", "The function is already at module level.", identifier);
        }
        let topStatement: ts.Node = declaration;
        while (topStatement.parent && !ts.isSourceFile(topStatement.parent)) topStatement = topStatement.parent;
        if (topStatement === declaration || !ts.isStatement(topStatement)) {
            throw new Refusal("not-a-nested-function", "The function is not inside a top-level statement.", identifier);
        }
        const symbol = analysis.checker.getSymbolAtLocation(identifier)!;
        if ((symbol.declarations ?? []).length !== 1) {
            throw new Refusal(
                "not-a-nested-function",
                "The function has overloads or merged declarations.",
                identifier,
            );
        }
        if (declaration.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword)) {
            throw new Refusal("not-a-nested-function", "The function is ambient.", identifier);
        }
        if (isReservedOrInvalidName(declaration.name.text))
            throw new Refusal("invalid-identifier", "The function's name is not usable at module level.", identifier);
        if (!ts.isExternalModule(sourceFile))
            throw new Refusal(
                "not-a-module",
                "The file is not a module, so the function would become a global.",
                identifier,
            );
        checkCapturesNothing(analysis.checker, declaration);
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see names as text.", identifier);
        }
        for (const reference of findReferences(analysis, workspace, declaration)) {
            if (isCallee(reference) || ts.isTypeQueryNode(reference.parent)) continue;
            throw new Refusal(
                "method-used-as-value",
                "The function is used other than by a plain call. Each run of the enclosing code creates another function object, and after the move there would be only one.",
                reference,
            );
        }
        const nameTaken = analysis.checker
            .getSymbolsInScope(
                sourceFile,
                ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Namespace | ts.SymbolFlags.Alias,
            )
            .some((candidate) => candidate.name === declaration.name!.text && candidate !== symbol);
        if (nameTaken) {
            throw new Refusal(
                "conflicting-declaration",
                `The module already declares or can see \`${declaration.name.text}\`.`,
                identifier,
            );
        }
        checkIsNotUsedByEmittedCode(
            analysis,
            sourceFile,
            declaration.name.text,
            identifier,
            "Rename the function first.",
        );
        const text = sourceFile.text;
        const moved = movedRange(sourceFile, declaration);
        const insertAt = topStatement.getStart(sourceFile, true);
        const topIndentation = text.slice(text.lastIndexOf("\n", insertAt - 1) + 1, insertAt);
        const functionText = reindent(sourceFile, moved.textStart, declaration.end, moved.indentation, topIndentation);
        const newline = newlineOf(text);
        const edits: TextEdit[] = [
            {
                fileName,
                start: insertAt,
                end: insertAt,
                newText: `${functionText}${newline}${newline}${topIndentation}`,
            },
            { fileName, start: moved.deleteStart, end: moved.deleteEnd, newText: "" },
        ];
        const refusal = verifyEdits(workspace, analysis, edits, {
            movedText: {
                fileName,
                oldStart: moved.deleteStart,
                oldEnd: moved.deleteEnd,
                insertedInto: fileName,
                insertedAt: insertAt,
            },
            expectedKeyOverride: (_occurrence, candidate) => (candidate === symbol ? "(unchecked)" : undefined),
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Move \`${qualifiedName(declaration)}\` to Module Level`,
                "Move to Module Level",
                commitTrailer(workspace, "move-to-module-level", request),
            ),
        );
    });
}

/** Refuses when the function names anything declared in an enclosing function, block, or class, or uses a surrounding `this` or `super`. */
function checkCapturesNothing(checker: ts.TypeChecker, declaration: ts.FunctionDeclaration) {
    forEachDescendant(declaration, (node) => {
        if (ts.isIdentifier(node)) {
            const parent = node.parent;
            if (ts.isPropertyAccessExpression(parent) && parent.name === node) return;
            if (ts.isQualifiedName(parent) && parent.right === node) return;
            if (
                (ts.isPropertyAssignment(parent) ||
                    ts.isPropertyDeclaration(parent) ||
                    ts.isMethodDeclaration(parent) ||
                    ts.isPropertySignature(parent) ||
                    ts.isMethodSignature(parent) ||
                    ts.isEnumMember(parent)) &&
                parent.name === node
            )
                return;
            if (
                (ts.isLabeledStatement(parent) || ts.isBreakStatement(parent) || ts.isContinueStatement(parent)) &&
                parent.label === node
            )
                return;
            if (ts.isJsxAttribute(parent)) return;
            const symbol = checker.getSymbolAtLocation(node);
            const symbols = [symbol];
            if (ts.isShorthandPropertyAssignment(parent))
                symbols.push(checker.getShorthandAssignmentValueSymbol(parent));
            for (const candidate of symbols) {
                for (const target of candidate?.declarations ?? []) {
                    if (isInside(target, declaration)) continue;
                    if (target === declaration) continue;
                    if (!isModuleLevelDeclaration(target)) {
                        throw new Refusal(
                            "captures-variable",
                            `\`${node.text}\` is declared in an enclosing scope, so the function can't leave it.`,
                            node,
                        );
                    }
                }
            }
        }
        if (node.kind === ts.SyntaxKind.SuperKeyword)
            throw new Refusal("captures-variable", "The function uses super.", node);
    });
}

function isCallee(reference: ts.Node): boolean {
    return ts.isCallExpression(reference.parent) && reference.parent.expression === reference;
}

function isInside(node: ts.Node, container: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent)
        if (current === container) return true;
    return false;
}

/** True for declarations visible throughout the module: not inside any block, function, class, or loop. */
function isModuleLevelDeclaration(declaration: ts.Node): boolean {
    for (let current: ts.Node | undefined = declaration.parent; current; current = current.parent) {
        if (ts.isSourceFile(current) || ts.isModuleBlock(current)) return true;
        if (
            ts.isBlock(current) ||
            ts.isFunctionLike(current) ||
            ts.isClassLike(current) ||
            ts.isCatchClause(current) ||
            ts.isIterationStatement(current, false) ||
            ts.isCaseBlock(current) ||
            ts.isInterfaceDeclaration(current) ||
            ts.isTypeAliasDeclaration(current)
        ) {
            if (
                (ts.isFunctionDeclaration(declaration) ||
                    ts.isClassDeclaration(declaration) ||
                    ts.isInterfaceDeclaration(declaration) ||
                    ts.isTypeAliasDeclaration(declaration) ||
                    ts.isEnumDeclaration(declaration)) &&
                current === declaration
            )
                continue;
            return false;
        }
    }
    return false;
}
