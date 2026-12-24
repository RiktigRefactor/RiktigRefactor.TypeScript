import ts from "typescript";
import { locationOf } from "./edits.js";
import { jsxFactoryNames } from "./emittedNames.js";
import { Refusal } from "./methodSupport.js";
import type { Warning } from "./protocol.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * For code that moves to another file. Refuses a relative `require` or `import()`, which would load another module.
 * The file and directory names that the code reads would change: refuses them too, unless the caller allows that,
 * and then returns a warning for each.
 */
export function checkFileRelativeCode(
    program: ts.Program,
    workspace: Workspace,
    moved: ts.Node,
    target: ts.SourceFile,
    allowCallerInfoChanges: boolean,
): Warning[] {
    const sourceFile = moved.getSourceFile();
    const warnings: Warning[] = [];
    if (sourceFile === target) return warnings;
    checkJsxMeansTheSame(program, moved, target);
    forEachDescendant(moved, (node) => {
        if (isRelativeLoad(node)) {
            throw new Refusal(
                "binding-would-change",
                "The moved code loads a module by a relative path, which would be resolved from another file.",
                node,
            );
        }
        if (!isCallerInformation(node)) return;
        const text = node.getText(sourceFile);
        if (!allowCallerInfoChanges) {
            throw new Refusal(
                "caller-info-would-change",
                `\`${text}\` would tell about another file after the move.`,
                node,
                "`allowCallerInfoChanges` (`--allow-caller-info-changes`) moves anyway, with a warning at each such use.",
            );
        }
        warnings.push({
            code: "caller-info-would-change",
            message: `\`${text}\` tells about another file after the move.`,
            location: locationOf(workspace, sourceFile.fileName, node.getStart(sourceFile), node.end),
        });
    });
    return warnings;
}

/** JSX calls a function that it does not name: each file can choose it, by a comment or by what it imports. */
function checkJsxMeansTheSame(program: ts.Program, moved: ts.Node, target: ts.SourceFile) {
    let jsx: ts.Node | undefined;
    forEachDescendant(moved, (node) => {
        if (ts.isJsxOpeningLikeElement(node) || ts.isJsxFragment(node)) jsx ??= node;
    });
    if (!jsx) return;
    const checker = program.getTypeChecker();
    const choicesOf = (file: ts.SourceFile) => {
        const comments = [...file.text.matchAll(/@jsx\w*\s+\S+/g)].map(([comment]) => comment);
        const names = jsxFactoryNames(program, file);
        const functions = checker
            .getSymbolsInScope(file, ts.SymbolFlags.Value | ts.SymbolFlags.Alias)
            .filter((symbol) => names.has(symbol.name))
            .map((symbol) => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol));
        return { comments: comments.join(), functions: new Set(functions) };
    };
    const [from, to] = [choicesOf(moved.getSourceFile()), choicesOf(target)];
    const isSame =
        from.comments === to.comments &&
        from.functions.size === to.functions.size &&
        [...from.functions].every((symbol) => to.functions.has(symbol));
    if (isSame) return;
    throw new Refusal(
        "binding-would-change",
        "The moved code has JSX, and the target file could make elements of it with another function.",
        jsx,
    );
}

function isCallerInformation(node: ts.Node): boolean {
    if (ts.isMetaProperty(node)) return node.keywordToken === ts.SyntaxKind.ImportKeyword;
    return ts.isIdentifier(node) && (node.text === "__filename" || node.text === "__dirname");
}

function isRelativeLoad(node: ts.Node): boolean {
    if (!ts.isCallExpression(node)) return false;
    const callee = node.expression;
    const isLoad =
        callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require");
    const [specifier] = node.arguments;
    if (!isLoad || !specifier) return false;
    return !ts.isStringLiteralLike(specifier) || specifier.text.startsWith(".");
}
