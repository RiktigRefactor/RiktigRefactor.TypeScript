import ts from "typescript";
import { skipParenthesesDownward } from "./semantics.js";

/**
 * True when the two functions are proven to do the same: they have the same tokens in the same syntax tree, and every
 * name means the same in both. Only their own names, `export` and `default`, the names of parameters, type parameters
 * and variables, whitespace, comments, and the semicolon that ends a statement can differ.
 */
export function isSameFunction(
    first: ts.FunctionDeclaration,
    second: ts.FunctionDeclaration,
    checker: ts.TypeChecker,
): boolean {
    const counterparts = new Map<ts.Node, ts.Node>();
    return (
        hasOnlyTokensAndTrivia(first) &&
        hasOnlyTokensAndTrivia(second) &&
        pairNodes(first, second, counterparts) &&
        [...counterparts].every(([node, other]) => meansTheSame(node, other))
    );

    function meansTheSame(node: ts.Node, other: ts.Node): boolean {
        if (ts.isCallLikeExpression(node) && ts.isCallLikeExpression(other)) {
            const called = checker.getResolvedSignature(node)?.declaration;
            const otherCalled = checker.getResolvedSignature(other)?.declaration;
            if (!isCounterpart(called, otherCalled)) return false;
        }
        if (!isName(node) || !isName(other) || node === first.name) return true;
        const symbols = symbolsOf(node);
        const otherSymbols = symbolsOf(other);
        return (
            symbols.length === otherSymbols.length &&
            symbols.every((symbol, index) => isSameSymbol(symbol, otherSymbols[index])) &&
            (node.text === other.text || canBeNamedDifferently(node, other, symbols[0]))
        );
    }

    /** What the name refers to; `{ name }` in an object names a value and a property. */
    function symbolsOf(name: ts.Identifier | ts.PrivateIdentifier): (ts.Symbol | undefined)[] {
        const symbols = [checker.getSymbolAtLocation(name)];
        if (ts.isShorthandPropertyAssignment(name.parent))
            symbols.push(checker.getShorthandAssignmentValueSymbol(name.parent));
        return symbols;
    }

    function isSameSymbol(symbol: ts.Symbol | undefined, other: ts.Symbol | undefined): boolean {
        if (symbol === other) return true;
        if (!symbol || !other) return false;
        const declarations = symbol.declarations ?? [];
        const otherDeclarations = other.declarations ?? [];
        // A property that no declaration gives, such as of a mapped type, belongs to an object that is compared too.
        return (
            declarations.length === otherDeclarations.length &&
            declarations.every((declaration, index) => isCounterpart(declaration, otherDeclarations[index]))
        );
    }

    function isCounterpart(node: ts.Node | undefined, other: ts.Node | undefined): boolean {
        return node === other || (node !== undefined && counterparts.get(node) === other);
    }

    function canBeNamedDifferently(node: ts.Node, other: ts.Node, symbol: ts.Symbol | undefined): boolean {
        if (symbol && symbol === checker.getSymbolAtLocation(first.name!)) return true;
        const declarations = symbol?.declarations ?? [];
        return (
            declarations.length > 0 &&
            declarations.every((declaration) => counterparts.has(declaration) && isOfVariableOrType(declaration)) &&
            !namesAProperty(node) &&
            !givesItsNameToAFunction(node) &&
            !givesItsNameToAFunction(other)
        );
    }
}

function isName(node: ts.Node): node is ts.Identifier | ts.PrivateIdentifier {
    return ts.isIdentifier(node) || ts.isPrivateIdentifier(node);
}

/** A kind of declaration whose name nothing can see at run time. */
function isOfVariableOrType(declaration: ts.Node): boolean {
    return (
        ts.isVariableDeclaration(declaration) ||
        ts.isBindingElement(declaration) ||
        ts.isParameter(declaration) ||
        ts.isTypeParameterDeclaration(declaration)
    );
}

/** `{ price }`, as a value or as a pattern, names a property too. */
function namesAProperty({ parent }: ts.Node): boolean {
    return (
        ts.isShorthandPropertyAssignment(parent) ||
        (ts.isBindingElement(parent) &&
            !parent.propertyName &&
            !parent.dotDotDotToken &&
            ts.isObjectBindingPattern(parent.parent))
    );
}

/** `const total = () => 1` gives the function the name `total`. */
function givesItsNameToAFunction(name: ts.Node): boolean {
    const { parent } = name;
    let given: ts.Expression | undefined;
    if (ts.isBinaryExpression(parent) && parent.left === name) given = parent.right;
    if (ts.isVariableDeclaration(parent) || ts.isBindingElement(parent) || ts.isParameter(parent))
        given = parent.initializer;
    if (!given) return false;
    const value = skipParenthesesDownward(given);
    return ts.isArrowFunction(value) || ts.isFunctionExpression(value) || ts.isClassExpression(value);
}

/** Records which node of one tree is at the place of which node of the other, or returns false when they differ. */
function pairNodes(node: ts.Node, other: ts.Node, counterparts: Map<ts.Node, ts.Node>): boolean {
    if (node.kind !== other.kind) return false;
    counterparts.set(node, other);
    const children = comparedChildren(node);
    const otherChildren = comparedChildren(other);
    if (children.length !== otherChildren.length) return false;
    if (children.length === 0 && !isName(node) && tokenText(node) !== tokenText(other)) return false;
    return children.every((child, index) => pairNodes(child, otherChildren[index], counterparts));
}

function comparedChildren(node: ts.Node): ts.Node[] {
    const children = node.getChildren().filter((child) => !ts.isJSDoc(child));
    // Without the semicolon, the parser ended the statement at the same place, as the trees are the same.
    const endsWithSemicolon = ts.isStatement(node) && children.at(-1)?.kind === ts.SyntaxKind.SemicolonToken;
    if (endsWithSemicolon) children.pop();
    if (!ts.isFunctionDeclaration(node)) return children;
    // Whether and how a function is exported is no part of what it does.
    const isOfExport = ({ kind }: ts.Node) =>
        kind === ts.SyntaxKind.ExportKeyword || kind === ts.SyntaxKind.DefaultKeyword;
    const isModifierList = (child: ts.Node) =>
        node.modifiers !== undefined && child.kind === ts.SyntaxKind.SyntaxList && child.pos === node.modifiers.pos;
    return children.flatMap((child) =>
        isModifierList(child) ? child.getChildren().filter((modifier) => !isOfExport(modifier)) : [child],
    );
}

/** White space is part of the text in JSX. */
function tokenText(token: ts.Node): string {
    return ts.isJsxText(token) ? token.getFullText() : token.getText();
}

/** Checks that the tree has all of the text, so that comparing its tokens compares everything. */
function hasOnlyTokensAndTrivia(func: ts.Node): boolean {
    const sourceFile = func.getSourceFile();
    const { text } = sourceFile;
    let checkedTo = func.getStart(sourceFile);
    let isComplete = true;
    const visit = (node: ts.Node) => {
        if (ts.isJSDoc(node)) return;
        const children = node.getChildren(sourceFile).filter((child) => !ts.isJSDoc(child));
        children.forEach(visit);
        if (children.length > 0 || node.kind === ts.SyntaxKind.SyntaxList) return;
        const start = ts.isJsxText(node) ? node.getFullStart() : node.getStart(sourceFile);
        if (start < checkedTo || !isTrivia(text.slice(checkedTo, start))) isComplete = false;
        checkedTo = node.end;
    };
    visit(func);
    return isComplete && checkedTo === func.end;
}

function isTrivia(text: string): boolean {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
    return scanner.scan() === ts.SyntaxKind.EndOfFileToken;
}
