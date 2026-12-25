import ts from "typescript";
import { EditMap, type TextEdit, toTextEdits } from "./edits.js";
import type { Result } from "./protocol.js";
import { refuse } from "./results.js";
import { forEachDescendant } from "./syntax.js";
import type { Workspace } from "./workspace.js";

/**
 * Refuses a result whose edits join code that was separate. Without semicolons, what is before a deleted or changed
 * statement can go on in what follows it, as in `let last = names` and then `(new Order).total()`.
 */
export function checkNothingIsJoined(workspace: Workspace, result: Result): Result {
    if (result.status !== "success") return result;
    const edits = toTextEdits(workspace, result.edits);
    const editMap = new EditMap(edits);
    for (const fileName of editMap.changedFiles) {
        if (fileName.endsWith(".json")) continue;
        const oldText = workspace.files.get(fileName)!;
        const newText = editMap.apply(fileName, oldText);
        const joined = findJoinedCode(fileName, oldText, newText, editMap.editsIn(fileName));
        if (joined === undefined) continue;
        return refuse(
            workspace,
            "would-introduce-errors",
            "Without a semicolon here, the code before and after the change would become one statement.",
            { fileName, start: joined, end: joined },
            "End the statement with a semicolon first.",
        );
    }
    return result;
}

/** Statements and class members, which a missing semicolon can join. */
interface Units {
    all: { start: number; end: number }[];
    starts: ReadonlySet<number>;
    ends: ReadonlySet<number>;
}

/** The place in the old text whose statement would begin or end elsewhere in the new one, or undefined. */
function findJoinedCode(
    fileName: string,
    oldText: string,
    newText: string,
    edits: readonly TextEdit[],
): number | undefined {
    const units = unitsOf(fileName, newText);
    let shift = 0;
    const shifts = edits.map((edit) => {
        const before = shift;
        shift += edit.newText.length - (edit.end - edit.start);
        return before;
    });
    for (const [index, edit] of edits.entries()) {
        const newStart = edit.start + shifts[index];
        if (isInsideWord(newText, newStart) && !isInsideWord(oldText, edit.start)) return edit.start;
        const newEnd = newStart + edit.newText.length;
        if (isInsideWord(newText, newEnd) && !isInsideWord(oldText, edit.end)) return edit.end;
    }
    const lengthened = (edit: TextEdit) => edit.newText.length - (edit.end - edit.start);
    /** Where the position is in the new text, before and after what is inserted there. */
    const newPlacesOf = (position: number) => {
        const before = edits.filter((edit) => edit.end <= position && edit.start < position);
        const insertedThere = edits.filter((edit) => edit.end === position && edit.start === position);
        const first = before.reduce((place, edit) => place + lengthened(edit), position);
        return [first, insertedThere.reduce((place, edit) => place + lengthened(edit), first)];
    };
    const startsUnit = (place: number) => {
        const start = skipTrivia(newText, place);
        const isLast = start === newText.length || newText[start] === "}";
        return isLast || units.starts.has(start) || (newText[start] === ";" && startsUnitAfter(start + 1));
    };
    const startsUnitAfter = (place: number) => units.starts.has(skipTrivia(newText, place));
    const endsUnit = (place: number) => units.ends.has(place) || units.ends.has(endWithSemicolon(newText, place));
    for (const { start, end } of unitsOf(fileName, oldText).all) {
        const isReplaced = edits.some((edit) => edit.start <= start && edit.end >= end);
        if (isReplaced) continue;
        const isStartReplaced = edits.some((edit) => edit.start < start && edit.end > start);
        if (!isStartReplaced && !newPlacesOf(start).some(startsUnit)) return start;
        const isEndReplaced = edits.some((edit) => edit.start < end && edit.end >= end);
        if (!isEndReplaced && !newPlacesOf(end).some(endsUnit)) return end;
    }
    return undefined;
}

function unitsOf(fileName: string, text: string): Units {
    const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
    const all: Units["all"] = [];
    forEachDescendant(sourceFile, (node) => {
        if (ts.isStatement(node) || ts.isClassElement(node))
            all.push({ start: node.getStart(sourceFile), end: node.end });
    });
    return {
        all,
        starts: new Set(all.map(({ start }) => start)),
        ends: new Set(all.map(({ end }) => end)),
    };
}

function skipTrivia(text: string, position: number): number {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
    scanner.resetTokenState(position);
    scanner.scan();
    return scanner.getTokenStart();
}

function endWithSemicolon(text: string, end: number): number {
    const next = skipTrivia(text, end);
    return text[next] === ";" ? next + 1 : end;
}

/** True between two characters of one name, keyword or number. */
function isInsideWord(text: string, position: number): boolean {
    const isPart = (character: string | undefined) => character !== undefined && /[\p{ID_Continue}$]/u.test(character);
    return isPart(text[position - 1]) && isPart(text[position]);
}
