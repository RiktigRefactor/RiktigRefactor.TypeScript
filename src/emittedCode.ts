import ts from "typescript";
import { CodeAndComments } from "./codeAndComments.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/** The JavaScript, and the declarations if the project has them, that the compiler writes for the file, without comments. */
export function emittedCode(workspace: Workspace, fileName: string): string {
    const program = workspace.createLanguageService().getProgram()!;
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile || sourceFile.isDeclarationFile) return "";
    const { jsx } = workspace.compilerOptions;
    const keepsJsx = jsx === ts.JsxEmit.Preserve || jsx === ts.JsxEmit.ReactNative;
    const outputs: string[] = [];
    program.emit(sourceFile, (outputName, text) => {
        if (!/\.[cm]?[jt]sx?$/.test(outputName)) return;
        let code = withoutPlacesInSource(text);
        // A `.js` file with JSX is parsed as such too.
        if (keepsJsx) code = withJsxChildrenAsRead(outputName, code);
        const tree = CodeAndComments.read(outputName, code)?.tree ?? [code];
        outputs.push(outputName, ...tree.map(withoutPointAfterNumber));
    });
    return outputs.join("\n");
}

/** The compiler writes `4 .toFixed()` as `4..toFixed()`, but keeps a comment after the number instead. */
function withoutPointAfterNumber(node: string): string {
    if (!node.startsWith(`${ts.SyntaxKind.NumericLiteral} `)) return node;
    return node.replace(/\.$/, "");
}

/** `"jsx": "react-jsxdev"` writes the line of each element, which any edit can change. */
function withoutPlacesInSource(text: string): string {
    return text.replace(/\b(lineNumber|columnNumber): \d+/g, "$1: 0");
}

/**
 * Where the compiler keeps JSX, it writes an expression with only a comment, but drops one that is empty, so the texts
 * around that become one. What reads the JSX sees another program only if there is text on both sides, or space at an
 * end of a text that is trimmed then. So this drops such expressions between other children, and trims the texts.
 */
function withJsxChildrenAsRead(fileName: string, text: string): string {
    const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
    const replacements: { start: number; end: number; newText: string }[] = [];
    const isText = (child: ts.JsxChild | undefined) =>
        child !== undefined && ts.isJsxText(child) && textAsRead(child.text) !== "";
    forEachDescendant(sourceFile, (node) => {
        if (!ts.isJsxElement(node) && !ts.isJsxFragment(node)) return;
        const isEmpty = (child: ts.JsxChild) => ts.isJsxExpression(child) && !child.expression;
        const isBlankText = (child: ts.JsxChild) => ts.isJsxText(child) && !isText(child);
        const others = node.children.filter((child) => !isEmpty(child) && !isBlankText(child));
        for (const child of node.children) {
            const { pos: start, end } = child;
            if (ts.isJsxText(child)) replacements.push({ start, end, newText: textAsRead(text.slice(start, end)) });
            if (!isEmpty(child)) continue;
            const before = others.findLast((other) => other.end <= start);
            const after = others.find((other) => other.pos >= end);
            replacements.push({ start, end, newText: isText(before) && isText(after) ? "{}" : "" });
        }
    });
    let result = text;
    for (const { start, end, newText } of replacements.sort((a, b) => b.start - a.start))
        result = result.slice(0, start) + newText + result.slice(end);
    return result;
}

/** JSX drops the line breaks of a text with the space around them, and lines without text. */
function textAsRead(text: string): string {
    const lines = text.split(/\r\n|[\n\r]/);
    return lines
        .map((line, index) => {
            let trimmed = line;
            if (index > 0) trimmed = trimmed.replace(/^[ \t]+/, "");
            if (index < lines.length - 1) trimmed = trimmed.replace(/[ \t]+$/, "");
            return trimmed;
        })
        .filter((line) => line !== "")
        .join(" ");
}
