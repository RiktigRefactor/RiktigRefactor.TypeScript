import ts from "typescript";
import type { CommitMessage, Position, Result, WarningCode } from "./protocol.js";
import { currentToolEnvironment } from "./reportIssue.js";
import { isParenthesesOrTypeAssertion } from "./semantics.js";
import { isValidIdentifierText } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/** How many places a refactoring changed, for the commit body. */
export interface ChangeCount {
    files: number;
    references: number;
}

/** The location of a request, and beside it the request's options under their protocol names. */
export interface TrailerRequest {
    file: string;
    /** A cursor. */
    position?: Position;
    /** A selection, with `end`. */
    start?: Position;
    end?: Position;
    experimental?: boolean;
}

/** Every trailer line of the commit message: what was done, so it can be replayed, and by which tool. */
export function commitTrailer(workspace: Workspace, refactoring: string, request: TrailerRequest): string {
    // The opt-in changes no edit, so it is left out; so is, by JSON, whatever is undefined.
    const { file, position, start, end, ...options } = { ...request, experimental: undefined };
    const fromRoot = (name: string) => workspace.relativePath(workspace.absolutePath(name));
    let location = `${fromRoot(file)}:${lineAndColumn((position ?? start)!)}`;
    if (end) location += `-${lineAndColumn(end)}`;
    let refactorLine = `Refactor: ${refactoring} typescript ${location}`;
    const json = JSON.stringify(replayable(options, fromRoot));
    if (json !== "{}") refactorLine += ` ${json}`;
    return `${refactorLine}\nRefactor-Tool: riktig-ts ${currentToolEnvironment().version}`;
}

function lineAndColumn({ line, column }: Position): string {
    return `${line}:${column}`;
}

/** The value with sorted keys, and every `file` in it relative to the workspace root. */
function replayable(value: unknown, fromRoot: (file: string) => string): unknown {
    if (Array.isArray(value)) return value.map((item) => replayable(item, fromRoot));
    if (typeof value !== "object" || value === null) return value;
    const sorted = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
    return Object.fromEntries(
        sorted.map(([key, item]) => {
            if (key === "file" && typeof item === "string") return [key, fromRoot(item)];
            return [key, replayable(item, fromRoot)];
        }),
    );
}

/** Whether a warning says that code may stop working, rather than that something else is lost. */
const tellsOfPossibleBreakage: Record<WarningCode, boolean> = {
    // Added after the message is made.
    "commit-failed": false,
    "comment-lost": false,
    "tool-may-read-comment": false,
    "visible-outside-workspace": true,
    "string-mentions-name": true,
    "dynamic-access-possible": true,
    "string-names-symbol": true,
    "caller-info-would-change": true,
};

const provenClaim = "Behavior-preserving ";

/**
 * A commit message in Arlo's Commit Notation; a refactoring by a trusted tool is `. r`, and `. c` if only comments change.
 * `admitWhatMayBreak` changes that for a result that relied on an `allow…` option or warns that something may break.
 */
export function commitMessage(
    subject: string,
    refactoringName: string,
    trailer: string,
    count?: ChangeCount,
    intention: "r" | "c" = "r",
): CommitMessage {
    let body = `${provenClaim}${refactoringName}`;
    if (count) body += ` across ${plural(count.files, "file")} (${plural(count.references, "reference")})`;
    return { subject: `. ${intention} ${subject}`, body: `${body}.`, trailer };
}

/**
 * The result, with a commit message that says `! r` if the request's `allow…` options were needed for it, or if it
 * warns that something may break.
 * Finds out whether an option was needed by running the refactoring again without them, so that no refactoring has to report it,
 * and a new `allow…` option is covered too. `run` must make the same checks as the run that gave `result`.
 */
export function admitWhatMayBreak<Request extends object>(
    result: Result,
    request: Request,
    run: (request: Request) => Result,
): Result {
    if (result.status !== "success") return result;
    const given = Object.entries(request)
        .filter(([name, value]) => name.startsWith("allow") && value)
        .map(([name]) => name)
        .sort();

    const makesTheSameEditsWithout = (options: readonly string[]) => {
        const rest = Object.entries(request).filter(([name]) => !options.includes(name));
        try {
            const other = run(Object.fromEntries(rest) as Request);
            return other.status === "success" && JSON.stringify(other.edits) === JSON.stringify(result.edits);
        } catch {
            // What can't be told counts as relied on.
            return false;
        }
    };

    let reliedOn = given.filter((option) => !makesTheSameEditsWithout([option]));
    const notNeededAlone = given.filter((option) => !reliedOn.includes(option));
    // Two options can each cover for the other.
    if (notNeededAlone.length > 1 && !makesTheSameEditsWithout(notNeededAlone)) reliedOn = given;
    const warned = new Set(result.warnings.map(({ code }) => code).filter((code) => tellsOfPossibleBreakage[code]));
    const causes: string[] = [];
    if (reliedOn.length > 0) causes.push(`relied on ${reliedOn.join(", ")}`);
    if (warned.size > 0) causes.push(`warned ${[...warned].sort().join(", ")}`);
    if (causes.length === 0) return result;

    const { subject, body, trailer } = result.commit;
    // Almost every change to a public declaration has this warning, and the workspace behaves as before.
    if (reliedOn.length === 0 && [...warned].every((code) => code === "visible-outside-workspace")) {
        const affected = `${body}\nCode outside the workspace may be affected: ${causes.join("; ")}.`;
        return { ...result, commit: { subject, body: affected, trailer } };
    }
    const commit = {
        subject: `!${subject.slice(1)}`,
        body: `${body.slice(provenClaim.length)}\nBehavior may change: ${causes.join("; ")}.`,
        trailer,
    };
    return { ...result, commit };
}

function plural(count: number, noun: string): string {
    if (count === 1) return `1 ${noun}`;
    return `${count} ${noun}s`;
}

/**
 * The declaration's name with the namespaces, classes and functions around it, such as `Order.total.count`.
 * `name` replaces the declaration's own name.
 */
export function qualifiedName(declaration: ts.Declaration, name?: string): string {
    let container: ts.Node = declaration.parent;
    // A parameter property, or `this.x = ...`, declares a member of the class, not a local of a function.
    if (ts.isParameterPropertyDeclaration(declaration, declaration.parent) || ts.isBinaryExpression(declaration)) {
        container = ts.findAncestor(declaration.parent, ts.isClassLike) ?? container;
    }
    let ownName = ownSegment(declaration);
    if (name !== undefined) ownName = segmentOfText(name);
    return join([...segmentsOutwardFrom(container), ownName]);
}

/** The qualified name of the function, class or namespace that holds the node; undefined at module level. */
export function enclosingName(node: ts.Node): string | undefined {
    for (let current: ts.Node | undefined = node.parent; current; current = current.parent) {
        // An object literal or an interface qualifies its members, but is not by itself a place where code is.
        const isPlaceOfCode = ts.isFunctionLike(current) || ts.isClassLike(current) || ts.isModuleDeclaration(current);
        if (isPlaceOfCode && containerSegment(current) !== undefined) return join(segmentsOutwardFrom(current));
    }
    return undefined;
}

/** ` in \`Order.total\``, or ` from ...`; nothing when the node is at module level. */
export function enclosingPhrase(preposition: "in" | "from", node: ts.Node): string {
    const name = enclosingName(node);
    if (name === undefined) return "";
    return ` ${preposition} \`${name}\``;
}

/**
 * The declaration that gives the identifier its name, also when the identifier is a use, here or in another file.
 * An import or export under the same name leads on to what it imports; `as`, default and namespace names stay.
 */
export function definitionOf(checker: ts.TypeChecker, identifier: ts.Node): ts.Declaration | undefined {
    let symbol = checker.getSymbolAtLocation(identifier);
    const parent = identifier.parent;
    if (ts.isShorthandPropertyAssignment(parent) && parent.name === identifier) {
        symbol = checker.getShorthandAssignmentValueSymbol(parent);
    }
    while (symbol && symbol.flags & ts.SymbolFlags.Alias) {
        const alias = symbol.declarations?.[0];
        if (!alias || !(ts.isImportSpecifier(alias) || ts.isExportSpecifier(alias)) || alias.propertyName) break;
        symbol = checker.getImmediateAliasedSymbol(symbol);
    }
    return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

function segmentsOutwardFrom(node: ts.Node): string[] {
    const segments: string[] = [];
    for (let current: ts.Node | undefined = node; current; current = current.parent) {
        const segment = containerSegment(current);
        if (segment !== undefined) segments.unshift(segment);
    }
    return segments;
}

/** The part that the node adds to the names of what is inside it, if any. */
function containerSegment(node: ts.Node): string | undefined {
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) return ownSegment(node);
    if (ts.isMethodDeclaration(node) || ts.isAccessor(node)) return ownSegment(node);
    if (ts.isConstructorDeclaration(node)) return "constructor";
    if (ts.isInterfaceDeclaration(node) || ts.isEnumDeclaration(node) || ts.isTypeAliasDeclaration(node))
        return ownSegment(node);
    if (ts.isModuleDeclaration(node)) {
        if (ts.isIdentifier(node.name) && !(node.flags & ts.NodeFlags.GlobalAugmentation)) return node.name.text;
        return undefined;
    }
    if (
        ts.isArrowFunction(node) ||
        ts.isFunctionExpression(node) ||
        ts.isClassExpression(node) ||
        ts.isObjectLiteralExpression(node)
    ) {
        return segmentOfValue(node);
    }
    return undefined;
}

/** A function, class or object literal is named by what it is assigned to. */
function segmentOfValue(value: ts.Expression): string | undefined {
    let outer: ts.Node = value;
    while (isParenthesesOrTypeAssertion(outer.parent)) outer = outer.parent;
    const parent = outer.parent;
    if (ts.isVariableDeclaration(parent) || ts.isPropertyDeclaration(parent) || ts.isPropertyAssignment(parent))
        return ownSegment(parent);
    if (ts.isExportAssignment(parent)) return "default";
    if ((ts.isFunctionExpression(value) || ts.isClassExpression(value)) && value.name) return value.name.text;
    return undefined;
}

function ownSegment(declaration: ts.Declaration): string {
    if (ts.isConstructorDeclaration(declaration)) return "constructor";
    const name = ts.getNameOfDeclaration(declaration);
    // Only `export default` declares a function or class without a name.
    if (!name) return "default";
    if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) return name.text;
    if (ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)) return segmentOfText(name.text);
    if (ts.isComputedPropertyName(name)) {
        const key = name.expression;
        if (ts.isStringLiteralLike(key)) return segmentOfText(key.text);
        return `[${key.getText()}]`;
    }
    return name.getText();
}

function segmentOfText(text: string): string {
    if (isValidIdentifierText(text.replace(/^#/, ""))) return text;
    if (/^\d+$/.test(text)) return `[${text}]`;
    return `[${JSON.stringify(text)}]`;
}

function join(segments: readonly string[]): string {
    let joined = "";
    for (const segment of segments) {
        if (joined !== "" && !segment.startsWith("[")) joined += ".";
        joined += segment;
    }
    return joined;
}
