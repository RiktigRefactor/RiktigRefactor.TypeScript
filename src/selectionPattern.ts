import ts from "typescript";
import { offsetOf, positionOf } from "./edits.js";
import type { Position, RefusalCode, RefusedResult } from "./protocol.js";
import type { Place } from "./refactorings.js";
import { RequestError, type Workspace } from "./workspace.js";

/** A location as a request gives it: positions, a pattern that checks them, or a pattern alone. */
export interface RequestedLocation {
    file: string;
    start?: Position;
    end?: Position;
    selectionPattern?: string;
}

interface Span {
    start: number;
    end: number;
}

/** The text as a pattern sees it, without a byte order mark and with `\n` line breaks, and its offsets in the file. */
function textToMatch(original: string) {
    const byteOrderMarkLength = Number(original.startsWith("\uFEFF"));
    const carriageReturns: number[] = [];
    for (let i = original.indexOf("\r\n"); i >= 0; i = original.indexOf("\r\n", i + 1)) carriageReturns.push(i);
    const text = original.slice(byteOrderMarkLength).replaceAll("\r\n", "\n");
    return {
        text,
        toOriginal(offset: number) {
            let result = offset + byteOrderMarkLength;
            for (const carriageReturn of carriageReturns) if (carriageReturn < result) result++;
            return result;
        },
        fromOriginal(offset: number) {
            const removedBefore = carriageReturns.filter((carriageReturn) => carriageReturn < offset).length;
            return Math.max(0, offset - removedBefore - byteOrderMarkLength);
        },
    };
}

/** `.` matches line breaks, `^` and `$` match at each line, and `d` tells where the capturing group is. */
const patternFlags = "msud";

interface Pattern {
    source: string;
    captures: boolean;
}

/** The pattern, or why it can't be used. */
function parsePattern(source: string): Pattern | string {
    let groups: number;
    try {
        new RegExp(source, patternFlags);
        // With an empty alternative it always matches, and the match has one entry per group.
        groups = new RegExp(`${source}|`, patternFlags).exec("")!.length - 1;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    if (groups > 1) return "It has more than one capturing group; write the others as `(?:…)`.";
    return { source, captures: groups === 1 };
}

/** The part of a match that is acted on: the capturing group if there is one. */
function targetOf(pattern: Pattern, match: RegExpExecArray): Span | undefined {
    const indices = match.indices![Number(pattern.captures)] as [number, number] | undefined;
    if (!indices) return undefined;
    return { start: indices[0], end: indices[1] };
}

/** The targets of the matches a left-to-right scan finds, which do not overlap. */
function targetsOf(pattern: Pattern, text: string): Span[] {
    const matches = [...text.matchAll(new RegExp(pattern.source, `g${patternFlags}`))];
    return matches.map((match) => targetOf(pattern, match)).filter((target) => target !== undefined);
}

/** Whether the pattern matches so that what it acts on is exactly the span. */
function matchesAt(pattern: Pattern, text: string, span: Span): boolean {
    if (!pattern.captures) {
        // The lookahead makes the match end where the span ends, and lets the pattern see the text around it.
        const rest = [...text.slice(span.end)].length;
        const anchored = new RegExp(`(?:${pattern.source})(?=[\\s\\S]{${rest}}(?![\\s\\S]))`, `y${patternFlags}`);
        anchored.lastIndex = span.start;
        return anchored.test(text);
    }
    // The group may follow context, so a match can start anywhere before it.
    const search = new RegExp(pattern.source, `g${patternFlags}`);
    for (let match = search.exec(text); match && match.index <= span.start; match = search.exec(text)) {
        const target = targetOf(pattern, match);
        if (target?.start === span.start && target.end === span.end) return true;
        search.lastIndex = match.index + String.fromCodePoint(text.codePointAt(match.index) ?? 0).length;
    }
    return false;
}

/** The token that the offset is in or at the start of. */
function tokenAt(fileName: string, text: string, offset: number): Span | undefined {
    const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
    let node: ts.Node = sourceFile;
    for (;;) {
        const child: ts.Node | undefined = node
            .getChildren(sourceFile)
            .find((candidate) => candidate.getStart(sourceFile) <= offset && offset < candidate.end);
        if (!child) break;
        node = child;
    }
    if (node.getChildCount(sourceFile) > 0 || ts.isSourceFile(node)) return undefined;
    return { start: node.getStart(sourceFile), end: node.end };
}

function describePlaces(text: string, offsets: number[]): string {
    const shown = offsets.slice(0, 10).map((offset) => {
        const { line, column } = positionOf(text, offset);
        return `${line}:${column}`;
    });
    if (offsets.length > shown.length) shown.push("…");
    return shown.join(", ");
}

/** The positions that were given, checked for the kind of location; undefined when a pattern has to find them. */
function givenPositions({ start, end, selectionPattern }: RequestedLocation, kind: "cursor" | "range") {
    if (!start) {
        if (end) throw new RequestError("A location with an `end` needs a `start`.");
        if (selectionPattern === undefined)
            throw new RequestError("A location needs a position or a `selectionPattern`.");
        return undefined;
    }
    if (kind === "range") {
        if (!end) throw new RequestError("This refactoring takes a range: give both `start` and `end`.");
        return { start, end };
    }
    if (end && (end.line !== start.line || end.column !== start.column))
        throw new RequestError("This refactoring takes a cursor: give `start` alone, or an equal `end`.");
    return { start, end: start };
}

/**
 * Checks the location against its selection pattern, or finds it by the pattern.
 * Returns where to act, or why not.
 */
export function resolveLocation(
    workspace: Workspace,
    location: RequestedLocation,
    kind: "cursor" | "range",
): Place | RefusedResult {
    const { file, selectionPattern } = location;
    const fileName = workspace.absolutePath(file);
    const original = workspace.files.get(fileName);
    if (original === undefined) throw new RequestError(`The file ${file} is not part of the workspace.`);
    const given = givenPositions(location, kind);
    if (selectionPattern === undefined) return { file, ...given! };

    const refused = (code: RefusalCode, message: string): RefusedResult => ({
        status: "refused",
        workspaceRoot: workspace.root,
        reasons: [{ code, message }],
    });
    const pattern = parsePattern(selectionPattern);
    if (typeof pattern === "string")
        return refused("invalid-selection-pattern", `The selection pattern can't be used: ${pattern}`);
    const { text, toOriginal, fromOriginal } = textToMatch(original);
    /** What the pattern has to match: the range, or the whole token at the cursor. */
    const actedOn = ({ start, end }: Span): Span | undefined => {
        if (kind === "range") return { start, end };
        const token = tokenAt(fileName, original, toOriginal(start));
        if (!token) return undefined;
        return { start: fromOriginal(token.start), end: fromOriginal(token.end) };
    };

    if (!given) {
        if (!pattern.captures) {
            return refused(
                "invalid-selection-pattern",
                "A location without a position needs a pattern with one capturing group around what to act on.",
            );
        }
        const targets = targetsOf(pattern, text);
        if (targets.length === 0) return refused("pattern-not-found", `The pattern matches nowhere in ${file}.`);
        if (targets.length > 1) {
            const places = describePlaces(
                original,
                targets.map((target) => toOriginal(target.start)),
            );
            return refused("pattern-ambiguous", `The pattern matches more than once in ${file}, at ${places}.`);
        }
        const [found] = targets;
        const span = actedOn(found);
        if (span?.start !== found.start || span.end !== found.end) {
            return refused(
                "selection-pattern-mismatch",
                "The capturing group is not the whole identifier or keyword that it starts in.",
            );
        }
        const start = positionOf(original, toOriginal(found.start));
        if (kind === "cursor") return { file, start, end: start };
        return { file, start, end: positionOf(original, toOriginal(found.end)) };
    }

    const startOffset = offsetOf(original, given.start);
    const endOffset = offsetOf(original, given.end);
    if (startOffset === undefined || endOffset === undefined)
        throw new RequestError(`The position is outside ${file}.`);
    const span = actedOn({ start: fromOriginal(startOffset), end: fromOriginal(endOffset) });
    if (span && matchesAt(pattern, text, span)) return { file, ...given };
    let actual = "no identifier or keyword";
    if (span) actual = `\`${text.slice(span.start, span.end)}\``;
    const matches = targetsOf(pattern, text).map((target) => toOriginal(target.start));
    let elsewhere = "It matches nowhere in the file.";
    if (matches.length > 0) elsewhere = `It matches at ${describePlaces(original, matches)}.`;
    return refused(
        "selection-pattern-mismatch",
        `The pattern does not match at ${given.start.line}:${given.start.column}, where there is ${actual}. ${elsewhere}`,
    );
}
