import ts from "typescript";
import { forEachDescendant } from "./syntax.js";

/** An expression of the selection that was not found where the selection moved to, or has another type there. */
export interface MovedExpressionTypeChange {
    expression: string;
    oldType: string;
    /** Undefined when the moved expression was not found. */
    newType?: string;
}

export function describeType(checker: ts.TypeChecker, type: ts.Type): string {
    return checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);
}

/**
 * The type as written by `typeToString` or `signatureToString` in arrow style, with each union's members sorted.
 * The order in which the compiler prints a union depends on which of its types it met first.
 */
export function withSortedUnions(typeText: string): string {
    const parsed = ts.createSourceFile("type.ts", `type _ = ${typeText};`, ts.ScriptTarget.Latest, true);
    const print = (node: ts.Node): string => {
        if (ts.isUnionTypeNode(node)) return node.types.map(print).sort().join(" | ");
        let text = "";
        let copiedUpTo = node.getStart(parsed);
        ts.forEachChild(node, (child) => {
            text += parsed.text.slice(copiedUpTo, child.getStart(parsed)) + print(child);
            copiedUpTo = child.end;
        });
        return text + parsed.text.slice(copiedUpTo, node.end);
    };
    return print((parsed.statements[0] as ts.TypeAliasDeclaration).type);
}

export function findMovedExpressionTypeChange(
    original: { checker: ts.TypeChecker; sourceFile: ts.SourceFile; selectedNodes: readonly ts.Node[] },
    changed: { checker: ts.TypeChecker; sourceFile: ts.SourceFile; bodyStart: number; bodyEnd: number },
    newStartOf: (node: ts.Node) => number,
    newEndOf: (node: ts.Node) => number,
    comparable: (typeText: string) => string = (typeText) => typeText,
): MovedExpressionTypeChange | undefined {
    const movedNodes = new Map<string, ts.Node>();
    forEachDescendant(changed.sourceFile, (node) => {
        const nodeStart = node.getStart(changed.sourceFile);
        if (nodeStart < changed.bodyStart || node.end > changed.bodyEnd) return;
        const key = `${nodeStart}:${node.end}:${node.kind}`;
        if (!movedNodes.has(key)) movedNodes.set(key, node);
    });
    let change: MovedExpressionTypeChange | undefined;
    const compare = (node: ts.Node) => {
        if (change) return;
        if (isExpressionWithAType(node)) {
            const moved = movedNodes.get(`${newStartOf(node)}:${newEndOf(node)}:${node.kind}`);
            const expression = node.getText(original.sourceFile);
            const oldType = describeType(original.checker, original.checker.getTypeAtLocation(node));
            if (!moved) {
                change = { expression, oldType };
                return;
            }
            const newType = describeType(changed.checker, changed.checker.getTypeAtLocation(moved));
            if (comparable(oldType) !== comparable(newType)) {
                change = { expression, oldType, newType };
                return;
            }
        }
        ts.forEachChild(node, compare);
    };
    for (const selected of original.selectedNodes) compare(selected);
    return change;
}

function isExpressionWithAType(node: ts.Node): boolean {
    if (node.kind === ts.SyntaxKind.ThisKeyword || ts.isOmittedExpression(node)) return false;
    return ts.isExpression(node) && !ts.isPartOfTypeNode(node);
}
