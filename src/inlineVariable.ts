import ts from "typescript";
import {
    checkExportIsOnlyUsedByName,
    isExportedFromItsModule,
    localExportSpecifiers,
    removeListItems,
} from "./moduleExports.js";
import { commitMessage, commitTrailer, enclosingPhrase } from "./commitMessage.js";
import { offsetOf, type TextEdit } from "./edits.js";
import { isStable, statementEvaluatingExactlyOnceInOrder } from "./expressionSupport.js";
import {
    analyze,
    checkIsNotMocked,
    findReferences,
    movedRange,
    nameResolvesTo,
    Refusal,
    refusalResult,
    successResult,
    symbolAtCursor,
    verifyEdits,
} from "./methodSupport.js";
import type { Position, Result } from "./protocol.js";
import { forEachDescendant } from "./syntax.js";
import { visibleOutsideWarnings } from "./visibility.js";
import { findDirectEval } from "./semantics.js";
import { isUsingDeclaration } from "./movedStatements.js";
import { RequestError, type Workspace } from "./workspace.js";

export interface InlineVariableRequest {
    file: string;
    position: Position;
}

export function inlineVariable(workspace: Workspace, request: InlineVariableRequest): Result {
    const fileName = workspace.absolutePath(request.file);
    const text = workspace.files.get(fileName);
    if (text === undefined) throw new RequestError(`The file ${request.file} is not part of the workspace.`);
    const offset = offsetOf(text, request.position);
    if (offset === undefined) throw new RequestError(`The position is outside ${request.file}.`);
    const analysis = analyze(workspace);
    try {
        const { symbol, identifier } = symbolAtCursor(analysis, workspace, fileName, offset);
        const declaration = symbol.valueDeclaration;
        const notInlinable = (why: string) => new Refusal("not-inlinable", `\`${identifier.text}\` ${why}`, identifier);
        if (!declaration || !ts.isVariableDeclaration(declaration) || !ts.isIdentifier(declaration.name)) {
            throw notInlinable("is not a variable declared with a name and an initializer.");
        }
        const list = declaration.parent;
        if (
            !ts.isVariableDeclarationList(list) ||
            !ts.isVariableStatement(list.parent) ||
            list.declarations.length !== 1
        ) {
            throw notInlinable("is not the only variable of its `const` statement.");
        }
        const statement = list.parent;
        if ((list.flags & ts.NodeFlags.Const) === 0) throw notInlinable("is not a `const`, so its value might change.");
        if (!declaration.initializer || declaration.type) {
            throw notInlinable("has no initializer, or has a type annotation that inlining would drop.");
        }
        if (isUsingDeclaration(statement)) throw notInlinable("is disposed at the end of its block.");
        const isExportModifier = (modifier: ts.ModifierLike) => modifier.kind === ts.SyntaxKind.ExportKeyword;
        if (statement.modifiers?.some((modifier) => !isExportModifier(modifier))) throw notInlinable("is ambient.");
        if (statement.modifiers?.length && !ts.isSourceFile(statement.parent))
            throw notInlinable("is a member of a namespace, whose uses the tool can't follow.");
        if (!(
            ts.isBlock(statement.parent) ||
            ts.isSourceFile(statement.parent) ||
            ts.isModuleBlock(statement.parent)
        )) {
            throw notInlinable("is declared in a place other than a block or module.");
        }
        const initializer = declaration.initializer;
        const sourceFile = declaration.getSourceFile();
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see names as text.");
        }
        const found = findReferences(analysis, workspace, declaration);
        const isExported = isExportedFromItsModule(analysis, declaration);
        const specifiers = isExported ? localExportSpecifiers(analysis, declaration) : [];
        // The `export { … }` of the file goes; an import of the name elsewhere is a use that can't be replaced.
        const references = found.filter((reference) => !specifiers.includes(reference.parent as ts.ExportSpecifier));
        if (isExported) {
            checkIsNotMocked(analysis, workspace, [fileName]);
            checkExportIsOnlyUsedByName(analysis, workspace, declaration);
            const elsewhere = references.find((reference) => reference.getSourceFile() !== sourceFile);
            if (elsewhere) {
                throw new Refusal(
                    "not-inlinable",
                    "The variable is used in another file, which the tool does not rewrite.",
                    elsewhere,
                );
            }
        }
        if (references.length === 0) {
            throw new Refusal(
                "not-inlinable",
                `\`${identifier.text}\` is never used; there is nothing to inline.`,
                declaration.name,
                "Use remove-dead-assignment-style cleanup instead.",
            );
        }
        for (const reference of references) {
            if (reference.getStart() < statement.end || reference.getSourceFile() !== sourceFile) {
                throw new Refusal(
                    "not-inlinable",
                    "A use comes before the declaration, where the variable would not be initialized.",
                    reference,
                );
            }
            for (
                let outer: ts.Node | undefined = reference.parent;
                outer && outer !== statement.parent;
                outer = outer.parent
            ) {
                if (ts.isFunctionDeclaration(outer)) {
                    throw new Refusal(
                        "not-inlinable",
                        "A use is in a function declaration, which can run before the variable is initialized.",
                        reference,
                    );
                }
            }
            const parent = reference.parent;
            if (
                !ts.isIdentifier(reference) ||
                ts.isShorthandPropertyAssignment(parent) ||
                ts.isExportSpecifier(parent) ||
                ts.isExportAssignment(parent) ||
                ts.isTypeQueryNode(parent) ||
                isInType(reference)
            ) {
                throw new Refusal(
                    "not-inlinable",
                    "A use of the variable can't be replaced by its value, such as a shorthand property, an export, or a `typeof` in a type.",
                    reference,
                );
            }
        }
        const checkRunsRightAfterTheDeclaration = (reference: ts.Node, why: string) => {
            const used = statementEvaluatingExactlyOnceInOrder(
                analysis,
                workspace,
                reference as ts.Expression,
                initializer,
            );
            const siblings = (statement.parent as ts.Block).statements;
            if (siblings[siblings.indexOf(statement) + 1] !== used) {
                throw new Refusal(
                    "initializer-not-stable",
                    `${why}, and the use is not in the statement right after the declaration.`,
                    reference,
                );
            }
        };
        const isStableInitializer =
            isStable(analysis, workspace, initializer, false) && !usesFunctionBindings(initializer);
        if (!isStableInitializer) {
            if (references.length !== 1) {
                throw new Refusal(
                    "initializer-not-stable",
                    "The initializer has effects or might change, so it can only be inlined into a single use.",
                    declaration.name,
                );
            }
            checkRunsRightAfterTheDeclaration(references[0], "The initializer has effects or might change");
        }
        checkNamesMeanTheSameAtUses(analysis, initializer, references);
        if (isStableInitializer && !isStable(analysis, workspace, initializer)) {
            // Reading a name throws when it has no value yet: an ambient declaration promises one the program might lack,
            // and a `let`, `const` or class of another scope might still be uninitialized. Where the declaration threw,
            // the first use must throw, so it has to run right where the declaration did.
            const first = references.reduce((earliest, reference) =>
                reference.getStart() < earliest.getStart() ? reference : earliest,
            );
            checkRunsRightAfterTheDeclaration(first, "Reading the initializer might throw");
        }

        const initializerText = text.slice(initializer.getStart(sourceFile), initializer.end);
        const edits: TextEdit[] = references.map((reference) => ({
            fileName: reference.getSourceFile().fileName,
            start: reference.getStart(),
            end: reference.end,
            newText: needsParentheses(initializer, reference) ? `(${initializerText})` : initializerText,
        }));
        const range = movedRange(sourceFile, statement);
        edits.push({ fileName, start: range.deleteStart, end: range.deleteEnd, newText: "" });
        const removedSpecifiers = new Set<ts.Node>(specifiers);
        for (const list of new Set(specifiers.map((specifier) => specifier.parent)))
            edits.push(...removeListItems(sourceFile, list.elements, removedSpecifiers));
        const refusal = verifyEdits(workspace, analysis, edits, {
            expectedKeyOverride: (occurrence) => {
                const inReference = references.some(
                    (reference) =>
                        reference.getSourceFile().fileName === occurrence.fileName &&
                        reference.getStart() === occurrence.position,
                );
                const inDeclaration =
                    occurrence.fileName === fileName &&
                    ((occurrence.position >= range.deleteStart && occurrence.position < range.deleteEnd) ||
                        specifiers.some(
                            (specifier) =>
                                occurrence.position >= specifier.getStart(sourceFile) &&
                                occurrence.position < specifier.end,
                        ));
                return inReference || inDeclaration ? "(unchecked)" : undefined;
            },
        });
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Inline Variable \`${declaration.name.getText()}\`${enclosingPhrase("in", declaration)}`,
                "Inline Variable",
                commitTrailer(workspace, "inline-variable", request),
            ),
            visibleOutsideWarnings(workspace, analysis.program, [declaration], "it removed"),
        );
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
}

function isInType(node: ts.Node): boolean {
    for (let current: ts.Node | undefined = node; current; current = current.parent) {
        if (ts.isTypeNode(current) && !ts.isExpressionWithTypeArguments(current)) return true;
        if (ts.isStatement(current)) return false;
    }
    return false;
}

function usesFunctionBindings(node: ts.Node): boolean {
    let uses = node.kind === ts.SyntaxKind.ThisKeyword;
    forEachDescendant(node, (descendant) => {
        if (
            descendant.kind === ts.SyntaxKind.ThisKeyword ||
            (ts.isIdentifier(descendant) && descendant.text === "arguments")
        )
            uses = true;
    });
    return uses;
}

function checkNamesMeanTheSameAtUses(
    analysis: ReturnType<typeof analyze>,
    initializer: ts.Expression,
    references: readonly ts.Node[],
) {
    const names: ts.Identifier[] = [];
    if (ts.isIdentifier(initializer)) names.push(initializer);
    forEachDescendant(initializer, (node) => {
        if (!ts.isIdentifier(node)) return;
        const parent = node.parent;
        if (ts.isPropertyAccessExpression(parent) && parent.name === node) return;
        if (ts.isPropertyAssignment(parent) && parent.name === node) return;
        names.push(node);
    });
    for (const name of names) {
        const symbol = analysis.checker.getSymbolAtLocation(name);
        if (!symbol) continue;
        for (const reference of references) {
            if (!nameResolvesTo(analysis.checker, reference, name.text, symbol)) {
                throw new Refusal(
                    "binding-would-change",
                    `At this use, \`${name.text}\` would mean something else than in the initializer.`,
                    reference,
                );
            }
        }
    }
}

function needsParentheses(initializer: ts.Expression, reference: ts.Node): boolean {
    const simple =
        ts.isIdentifier(initializer) ||
        ts.isNumericLiteral(initializer) ||
        ts.isStringLiteral(initializer) ||
        ts.isNoSubstitutionTemplateLiteral(initializer) ||
        ts.isParenthesizedExpression(initializer) ||
        ts.isCallExpression(initializer) ||
        ts.isPropertyAccessExpression(initializer) ||
        ts.isElementAccessExpression(initializer) ||
        ts.isArrayLiteralExpression(initializer) ||
        initializer.kind === ts.SyntaxKind.ThisKeyword ||
        initializer.kind === ts.SyntaxKind.TrueKeyword ||
        initializer.kind === ts.SyntaxKind.FalseKeyword ||
        initializer.kind === ts.SyntaxKind.NullKeyword;
    if (simple && !(ts.isCallExpression(initializer) && ts.isNewExpression(reference.parent))) return false;
    const parent = reference.parent;
    const isPlainPosition =
        ts.isReturnStatement(parent) ||
        (ts.isVariableDeclaration(parent) && parent.initializer === reference) ||
        (ts.isCallExpression(parent) && parent.arguments.includes(reference as ts.Expression));
    return !(
        isPlainPosition &&
        !(ts.isBinaryExpression(initializer) && initializer.operatorToken.kind === ts.SyntaxKind.CommaToken) &&
        !ts.isObjectLiteralExpression(initializer)
    );
}
