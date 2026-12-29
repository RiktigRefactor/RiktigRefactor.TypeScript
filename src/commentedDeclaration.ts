import ts from "typescript";
import type { CodeAndComments, WholeComment } from "./codeAndComments.js";
import { qualifiedName } from "./commitMessage.js";
import { skipParenthesesDownward } from "./semantics.js";
import { forEachDescendant } from "./syntax.js";

/**
 * The qualified name of the declaration that a comment is about: the one on the line right below it, or else the
 * innermost one around it. Undefined when there is none.
 */
export function commentedDeclarationName(file: CodeAndComments, comment: WholeComment): string | undefined {
    const { sourceFile } = file;
    let below: ts.Declaration | undefined;
    let around: ts.Declaration | undefined;
    const isAlone = file.isAloneOnItsLines(comment);
    forEachDescendant(sourceFile, (node) => {
        const declaration = declarationOf(node);
        if (!declaration) return;
        const start = node.getStart(sourceFile);
        if (start < comment.start && node.end >= comment.end) around = declaration;
        const line = file.lineOf(start);
        const isBelow = line === comment.lastLine + 1 && file.isBlank(file.startOfLine(line), start);
        if (isAlone && isBelow) below ??= declaration;
    });
    const declaration = below ?? around;
    return declaration && qualifiedName(declaration);
}

/** The declaration that has a name in commit messages; of a statement that declares several variables, the first. */
function declarationOf(node: ts.Node): ts.Declaration | undefined {
    if (ts.isVariableStatement(node)) {
        const [first] = node.declarationList.declarations;
        if (!first || !ts.isIdentifier(first.name)) return undefined;
        return !isInFunction(node) || isFunctionOrClass(first.initializer) ? first : undefined;
    }
    if (ts.isPropertyAssignment(node))
        return !isInFunction(node) || isFunctionOrClass(node.initializer) ? node : undefined;
    const isNamed =
        ts.isConstructorDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) ||
        ts.isEnumDeclaration(node) ||
        ts.isEnumMember(node) ||
        ts.isPropertyDeclaration(node) ||
        ts.isPropertySignature(node) ||
        ts.isMethodDeclaration(node) ||
        ts.isMethodSignature(node) ||
        ts.isAccessor(node) ||
        (ts.isModuleDeclaration(node) && !(node.flags & ts.NodeFlags.GlobalAugmentation));
    return isNamed ? node : undefined;
}

function isInFunction(node: ts.Node): boolean {
    return ts.findAncestor(node.parent, ts.isFunctionLike) !== undefined;
}

function isFunctionOrClass(value: ts.Expression | undefined): boolean {
    if (!value) return false;
    const inner = skipParenthesesDownward(value);
    return ts.isArrowFunction(inner) || ts.isFunctionExpression(inner) || ts.isClassExpression(inner);
}
