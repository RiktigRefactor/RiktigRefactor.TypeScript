import ts from "typescript";
import { isUsedByEmittedCode } from "./emittedNames.js";
import { commitMessage } from "./commitMessage.js";
import type { TextEdit } from "./edits.js";
import {
    expressionSpanning,
    isReservedOrInvalidName,
    newlineOf,
    offsetsOfRange,
    type RangeRequest,
} from "./expressionSupport.js";
import { analyze, Refusal, refusalResult, successResult, verifyEdits } from "./methodSupport.js";
import { isUsableBeforeItsModuleRan } from "./moduleGraph.js";
import type { Result } from "./protocol.js";
import { findDirectEval } from "./semantics.js";
import type { Workspace } from "./workspace.js";

export interface ExtractConstantRequest extends RangeRequest {
    newName: string;
}

export function extractConstant(workspace: Workspace, request: ExtractConstantRequest): Result {
    const { fileName, text, start, end } = offsetsOfRange(workspace, request);
    const analysis = analyze(workspace);
    try {
        const selection = expressionSpanning(analysis, fileName, text, start, end);
        if (!selection || !isImmutableLiteral(selection)) {
            throw new Refusal(
                "not-a-literal",
                "The selection is not exactly one number, string, boolean, or null literal.",
                selection,
                "Only literals whose value is a primitive can be extracted; an object or array literal would be shared.",
            );
        }
        const sourceFile = selection.getSourceFile();
        if (!ts.isExternalModule(sourceFile)) {
            throw new Refusal("not-a-module", "The file is not a module, so the constant would become a global.");
        }
        if (isReservedOrInvalidName(request.newName)) {
            throw new Refusal("invalid-identifier", `\`${request.newName}\` is not a valid constant name.`);
        }
        checkPosition(selection);
        if (findDirectEval(analysis.program, workspace, new Set([fileName]))) {
            throw new Refusal("direct-eval", "The file calls eval directly, which can see names as text.");
        }
        const isNameUsed = analysis.checker
            .getSymbolsInScope(
                selection,
                ts.SymbolFlags.Value | ts.SymbolFlags.Type | ts.SymbolFlags.Namespace | ts.SymbolFlags.Alias,
            )
            .some((symbol) => symbol.name === request.newName);
        if (isNameUsed) {
            throw new Refusal(
                "conflicting-declaration",
                `\`${request.newName}\` is already declared where the constant would be visible.`,
                selection,
            );
        }
        if (isUsedByEmittedCode(analysis.program, sourceFile, request.newName)) {
            throw new Refusal(
                "runtime-protocol-name",
                `\`${request.newName}\` is a name that the module system or the compiler's emitted code uses.`,
            );
        }
        if (isInHoistedFunction(selection) && isUsableBeforeItsModuleRan(analysis.program, workspace, fileName)) {
            throw new Refusal(
                "initialization-order",
                "The file is in an import cycle, so another module could call this function before the constant is initialized.",
                selection,
            );
        }
        const anchor = sourceFile.statements.find(
            (statement) => !ts.isImportDeclaration(statement) && !isDirective(statement),
        )!;
        const insertAt = anchor.getStart(sourceFile, true);
        const newline = newlineOf(text);
        const previous = sourceFile.statements[sourceFile.statements.indexOf(anchor) - 1];
        const hasBlankLineBefore = previous !== undefined && /\n[ \t]*\r?\n/.test(text.slice(previous.end, insertAt));
        const follows = previous !== undefined && !hasBlankLineBefore ? newline : "";
        const literalText = text.slice(selection.getStart(sourceFile), selection.end);
        const edits: TextEdit[] = [
            {
                fileName,
                start: insertAt,
                end: insertAt,
                newText: `${follows}const ${request.newName} = ${literalText};${newline}${newline}`,
            },
            {
                fileName,
                start: selection.getStart(sourceFile),
                end: selection.end,
                newText: spaceIfNeeded(text, selection, request.newName),
            },
        ];
        const refusal = verifyEdits(workspace, analysis, edits, {});
        if (refusal) return refusal;
        return successResult(
            workspace,
            edits,
            commitMessage(
                `Extract Constant \`${request.newName}\``,
                "Extract Constant",
                `Refactor: extract-constant typescript ${workspace.relativePath(fileName)}:${request.start.line}:${request.start.column}`,
            ),
        );
    } catch (error) {
        if (error instanceof Refusal) return refusalResult(workspace, error);
        throw error;
    }
}

function isImmutableLiteral(node: ts.Expression): boolean {
    if (ts.isPrefixUnaryExpression(node)) {
        return node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand);
    }
    return (
        ts.isNumericLiteral(node) ||
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        node.kind === ts.SyntaxKind.TrueKeyword ||
        node.kind === ts.SyntaxKind.FalseKeyword ||
        node.kind === ts.SyntaxKind.NullKeyword
    );
}

function isDirective(statement: ts.Statement): boolean {
    return ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression);
}

/** True inside a function declaration of the module's top level, which exists before any statement of the module runs. */
function isInHoistedFunction(node: ts.Node): boolean {
    let topLevel = node;
    while (!ts.isSourceFile(topLevel.parent)) topLevel = topLevel.parent;
    return ts.isFunctionDeclaration(topLevel);
}

function checkPosition(selection: ts.Expression) {
    const parent = selection.parent;
    const refuse = (why: string) =>
        new Refusal("literal-position", `The literal is ${why}, where a name would not mean the same.`, selection);
    if (ts.isExpressionStatement(parent)) throw refuse("a whole statement, such as a directive");
    if (
        (ts.isPropertyAssignment(parent) ||
            ts.isPropertyDeclaration(parent) ||
            ts.isMethodDeclaration(parent) ||
            ts.isEnumMember(parent) ||
            ts.isPropertySignature(parent) ||
            ts.isImportSpecifier(parent) ||
            ts.isExportSpecifier(parent)) &&
        (parent as ts.NamedDeclaration).name === selection
    ) {
        throw refuse("a property name");
    }
    if (ts.isBindingElement(parent)) throw refuse("a destructuring property name");
    if (ts.isElementAccessExpression(parent) && parent.argumentExpression === selection) {
        // a bracket access by a literal is fine as a value, but `obj["x"]` is narrowed by name, so refuse
        throw refuse("a bracket access key");
    }
    for (let node: ts.Node | undefined = selection; node; node = node.parent) {
        if (
            ts.isTypeNode(node) ||
            ts.isEnumDeclaration(node) ||
            ts.isDecorator(node) ||
            ts.isImportDeclaration(node) ||
            ts.isExportDeclaration(node) ||
            ts.isExternalModuleReference(node) ||
            ts.isJsxAttribute(node) ||
            (ts.isCaseClause(node) && node.expression === selection)
        ) {
            throw refuse("in a type, an enum, a decorator, a module specifier, a case label, or JSX");
        }
    }
    if (ts.isTemplateSpan(parent) || ts.isTaggedTemplateExpression(parent)) throw refuse("in a template");
}

function spaceIfNeeded(text: string, selection: ts.Expression, name: string) {
    const before = text[selection.getStart() - 1];
    return before !== undefined && /[A-Za-z0-9_$]/.test(before) ? " " + name : name;
}
