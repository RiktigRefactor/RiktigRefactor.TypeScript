import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import { applyProtocolEdits, positionOf } from "../src/edits.js";
import {
    changeComment,
    convertToInstanceMethod,
    extractConstant,
    extractIife,
    extractMethod,
    extractObjectFromArguments,
    extractVariable,
    inlineFunction,
    inlineVariable,
    introduceGuardClause,
    makeMethodStatic,
    moveStaticMember,
    moveToModule,
    moveToModuleLevel,
    removeComment,
    removeDeadAssignment,
    removeUnusedImport,
    rename,
    replaceDuplicateFunction,
    replaceParameterWithValue,
    returnFromEachBranch,
    unrollLoop,
} from "../src/index.js";
import type { Position, Result } from "../src/protocol.js";
import { Workspace } from "../src/workspace.js";
import { naiveCommentEdit } from "./naive/naiveCommentEdit.js";
import { naiveExtractIife } from "./naive/naiveExtractIife.js";
import { naiveExtractMethod } from "./naive/naiveExtractMethod.js";
import { naiveRename } from "./naive/naiveRename.js";
import { compileAndRun, compileAndRunOnDisk, type ProgramOnDisk, writeProgram } from "./programRunner.js";

const repositoryRoot = path.resolve(__dirname, "../..");
const casesRoot = path.join(repositoryRoot, "tests", "cases");
const writeExpected = process.env.RIKTIG_WRITE_EXPECTED === "1";

/** With a tsconfig in `input/`, the other fields of `ProgramOnDisk` say how to load and run the case. */
interface CaseMetadata extends Omit<ProgramOnDisk, "files"> {
    options?: { newName?: string; [option: string]: unknown };
    refuse?: string;
    naiveShouldFail?: boolean;
    warnings?: string[];
    spec: string[];
    notes?: string;
}

interface Selection {
    file: string;
    start: Position;
    end: Position;
}

const cursorMarker = "/*|*/";
const rangeStartMarker = "/*[*/";
const rangeEndMarker = "/*]*/";
/** A labeled marker: the cursor of the function to keep. */
const keepMarker = "/*keep:|*/";

function findCaseDirectories(directory: string): string[] {
    if (fs.existsSync(path.join(directory, "case.json"))) return [directory];
    return fs
        .readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name))
        .flatMap((entry) => findCaseDirectories(path.join(directory, entry.name)));
}

function readFilesRecursively(directory: string): Map<string, string> {
    const files = new Map<string, string>();
    if (!fs.existsSync(directory)) return files;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true, recursive: true })) {
        if (!entry.isFile()) continue;
        const absolute = path.join(entry.parentPath, entry.name);
        files.set(path.relative(directory, absolute).replace(/\\/g, "/"), fs.readFileSync(absolute, "utf8"));
    }
    return files;
}

function removeMarkers(files: Map<string, string>): {
    files: Map<string, string>;
    selection: Selection;
    keep?: { file: string; start: Position };
} {
    const unmarked = new Map<string, string>();
    let selection: Selection | undefined;
    let keep: { file: string; start: Position } | undefined;
    for (const [file, marked] of files) {
        let text = marked;
        const keepOffset = text.indexOf(keepMarker);
        if (keepOffset >= 0) {
            text = text.replace(keepMarker, "");
            const before = [cursorMarker, rangeStartMarker, rangeEndMarker].reduce(
                (remaining, marker) => remaining.replace(marker, ""),
                text.slice(0, keepOffset),
            );
            const unmarkedText = before + text.slice(keepOffset);
            keep = { file, start: positionOf(unmarkedText, before.length) };
            unmarked.set(file, text);
        }
        const cursor = text.indexOf(cursorMarker);
        const rangeStart = text.indexOf(rangeStartMarker);
        if (cursor >= 0) {
            assert.equal(selection, undefined, "Only one file may hold a selection marker");
            const withoutMarker = text.replace(cursorMarker, "");
            const position = positionOf(withoutMarker, cursor);
            selection = { file, start: position, end: position };
            unmarked.set(file, withoutMarker);
        } else if (rangeStart >= 0) {
            assert.equal(selection, undefined, "Only one file may hold a selection marker");
            const withoutStart = text.replace(rangeStartMarker, "");
            const rangeEnd = withoutStart.indexOf(rangeEndMarker);
            assert.ok(rangeEnd >= 0, `${file} has ${rangeStartMarker} without ${rangeEndMarker}`);
            const withoutMarkers = withoutStart.replace(rangeEndMarker, "");
            selection = {
                file,
                start: positionOf(withoutMarkers, rangeStart),
                end: positionOf(withoutMarkers, rangeEnd),
            };
            unmarked.set(file, withoutMarkers);
        } else {
            unmarked.set(file, text);
        }
    }
    assert.ok(selection, "The input has no selection marker");
    return { files: unmarked, selection, keep };
}

type RangeRefactoring = (
    workspace: Workspace,
    request: { file: string; start: Position; end: Position; [option: string]: unknown },
) => Result;

/** Refactorings that take a selected range and options. */
const rangeRefactorings: Record<string, RangeRefactoring> = {
    "extract-variable": extractVariable as unknown as RangeRefactoring,
    "extract-constant": extractConstant as unknown as RangeRefactoring,
    "change-comment": changeComment as unknown as RangeRefactoring,
    "remove-comment": removeComment,
};

type CursorRefactoring = (
    workspace: Workspace,
    request: { file: string; position: Position; [option: string]: unknown },
    options?: { naive?: boolean },
) => Result;

/** Refactorings that take a cursor and options, with a `naive` option the edge cases run against. */
const cursorRefactorings: Record<string, CursorRefactoring> = {
    "make-method-static": makeMethodStatic,
    "move-static-member": moveStaticMember as unknown as CursorRefactoring,
    "inline-variable": (workspace, request) => inlineVariable(workspace, request),
    "remove-unused-import": (workspace, request) => removeUnusedImport(workspace, request),
    "introduce-guard-clause": (workspace, request) => introduceGuardClause(workspace, request),
    "move-to-module-level": (workspace, request) => moveToModuleLevel(workspace, request),
    "remove-dead-assignment": (workspace, request) => removeDeadAssignment(workspace, request),
    "replace-parameter-with-value": (workspace, request) => replaceParameterWithValue(workspace, request),
    "return-from-each-branch": (workspace, request) => returnFromEachBranch(workspace, request),
    "unroll-loop": (workspace, request) => unrollLoop(workspace, request),
    "convert-to-instance-method": convertToInstanceMethod as unknown as CursorRefactoring,
    "move-to-module": moveToModule as unknown as CursorRefactoring,
    "inline-function": (workspace, request) => inlineFunction(workspace, request),
    "extract-object-from-arguments": extractObjectFromArguments as unknown as CursorRefactoring,
    "replace-duplicate-method": replaceDuplicateFunction as unknown as CursorRefactoring,
};

function runRefactoring(
    refactoring: string,
    workspace: Workspace,
    selection: Selection,
    metadata: CaseMetadata,
): Result {
    if (refactoring === "rename") {
        return rename(workspace, {
            experimental: true,
            file: selection.file,
            position: selection.start,
            newName: metadata.options!.newName!,
            allowDynamicAccess: metadata.options!.allowDynamicAccess === true,
        });
    }
    if (refactoring === "extract-iife") {
        return extractIife(workspace, {
            experimental: true,
            file: selection.file,
            start: selection.start,
            end: selection.end,
        });
    }
    if (refactoring === "extract-method") {
        return extractMethod(workspace, {
            experimental: true,
            file: selection.file,
            start: selection.start,
            end: selection.end,
            newName: metadata.options!.newName!,
        });
    }
    const rangeRefactoring = rangeRefactorings[refactoring];
    if (rangeRefactoring)
        return rangeRefactoring(workspace, {
            experimental: true,
            file: selection.file,
            start: selection.start,
            end: selection.end,
            ...metadata.options,
        });
    const cursorRefactoring = cursorRefactorings[refactoring];
    if (!cursorRefactoring) throw new Error(`Unknown refactoring ${refactoring}`);
    return cursorRefactoring(workspace, {
        experimental: true,
        file: selection.file,
        position: selection.start,
        ...metadata.options,
    });
}

function runNaive(refactoring: string, workspace: Workspace, selection: Selection, metadata: CaseMetadata) {
    if (refactoring === "rename")
        return naiveRename(workspace, selection.file, selection.start, metadata.options!.newName!);
    if (refactoring === "extract-iife")
        return naiveExtractIife(workspace, selection.file, selection.start, selection.end);
    if (refactoring === "extract-method") {
        const newName = metadata.options!.newName!;
        return naiveExtractMethod(workspace, selection.file, selection.start, selection.end, newName);
    }
    if (refactoring === "change-comment" || refactoring === "remove-comment") {
        const newText = metadata.options?.newText as string | undefined;
        return naiveCommentEdit(workspace, selection.file, selection.start, selection.end, newText);
    }
    if (!cursorRefactorings[refactoring])
        throw new Error(`${refactoring} has no naive implementation; don't set naiveShouldFail.`);
    const request = { experimental: true, file: selection.file, position: selection.start, ...metadata.options };
    return applyNaive(workspace, cursorRefactorings[refactoring](workspace, request, { naive: true }));
}

function applyNaive(workspace: Workspace, result: Result): Map<string, string> {
    if (result.status !== "success") return new Map();
    return applyProtocolEdits(workspace, result.edits);
}

/** The program of a case, before or after a change. */
interface CaseProgram {
    workspace: Workspace;
    run(changed?: ReadonlyMap<string, string>): { passed: boolean; failure?: string };
    /** The text of the files after the change, by their path relative to the case's input. */
    filesAfter(changed: ReadonlyMap<string, string>): Map<string, string>;
    dispose(): void;
}

function programInMemory(inputDirectory: string, files: ReadonlyMap<string, string>): CaseProgram {
    const workspace = Workspace.fromRelativeFiles(inputDirectory, files);
    return {
        workspace,
        run: (changed = new Map()) => compileAndRun(workspace.withChangedFiles(changed)),
        filesAfter: (changed) =>
            new Map(
                [...workspace.withChangedFiles(changed).files].map(([name, text]) => [
                    workspace.relativePath(name),
                    text,
                ]),
            ),
        dispose: () => {},
    };
}

function programOnDisk(files: ReadonlyMap<string, string>, metadata: CaseMetadata): CaseProgram {
    const directory = writeProgram({ ...metadata, files });
    const filesAfter = (changed: ReadonlyMap<string, string>) => {
        const after = new Map(files);
        for (const [name, text] of changed) after.set(path.relative(directory, name).replace(/\\/g, "/"), text);
        return after;
    };
    return {
        workspace: Workspace.fromTsconfig(path.join(directory, metadata.workspace ?? "tsconfig.json")),
        run: (changed = new Map()) => compileAndRunOnDisk({ ...metadata, files: filesAfter(changed) }),
        filesAfter,
        dispose: () => {
            fs.rmSync(directory, { recursive: true, force: true });
        },
    };
}

function describeResult(result: Result) {
    return JSON.stringify(result, undefined, 2);
}

for (const refactoring of fs.readdirSync(casesRoot).sort()) {
    describe(refactoring, () => {
        for (const caseDirectory of findCaseDirectories(path.join(casesRoot, refactoring))) {
            const caseName = path.relative(path.join(casesRoot, refactoring), caseDirectory).replace(/\\/g, "/");
            test(caseName, () => {
                const metadata: CaseMetadata = JSON.parse(
                    fs.readFileSync(path.join(caseDirectory, "case.json"), "utf8"),
                );
                assert.ok(
                    metadata.spec?.length > 0,
                    "case.json must cite the language-specification sections it covers",
                );
                const inputDirectory = path.join(caseDirectory, "input");
                const { files, selection, keep } = removeMarkers(readFilesRecursively(inputDirectory));
                if (keep) metadata.options = { ...metadata.options, keep };
                const isOnDisk = files.has(metadata.workspace ?? "tsconfig.json");
                assert.ok(isOnDisk || files.has("main.ts"), "The input needs a main.ts entry point");
                const program = isOnDisk ? programOnDisk(files, metadata) : programInMemory(inputDirectory, files);
                try {
                    checkCase(caseDirectory, metadata, program, selection);
                } finally {
                    program.dispose();
                }
            });
        }
    });

    function checkCase(
        caseDirectory: string,
        metadata: CaseMetadata,
        program: CaseProgram,
        { file, ...range }: Selection,
    ) {
        const { workspace } = program;
        // The selection's file is relative to the input, and a request's to the tsconfig.
        const selection = { ...range, file: path.posix.relative(path.posix.dirname(metadata.workspace ?? "."), file) };
        const inputOutcome = program.run();
        assert.ok(inputOutcome.passed, `The input program must compile and pass:\n${inputOutcome.failure}`);

        const result = runRefactoring(refactoring, workspace, selection, metadata);
        const expectedDirectory = path.join(caseDirectory, "expected");
        if (metadata.refuse) {
            assert.equal(result.status, "refused", describeResult(result));
            if (result.status === "refused")
                assert.equal(result.reasons[0].code, metadata.refuse, describeResult(result));
            assert.ok(!fs.existsSync(expectedDirectory), "A refusal case has no expected/ directory");
        } else {
            assert.equal(result.status, "success", describeResult(result));
            if (result.status !== "success") return;
            const changed = applyProtocolEdits(workspace, result.edits);
            const actual = program.filesAfter(changed);
            if (writeExpected) {
                for (const [file, text] of actual) {
                    const target = path.join(expectedDirectory, file);
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    fs.writeFileSync(target, text);
                }
            }
            assert.deepEqual(actual, readFilesRecursively(expectedDirectory), "The output must match expected/");
            if (metadata.warnings)
                assert.deepEqual(
                    result.warnings.map((warning) => warning.code),
                    metadata.warnings,
                );
            const outputOutcome = program.run(changed);
            assert.ok(outputOutcome.passed, `The output program must compile and pass:\n${outputOutcome.failure}`);
        }

        if (metadata.naiveShouldFail) {
            const naiveOutcome = program.run(runNaive(refactoring, workspace, selection, metadata));
            assert.ok(
                !naiveOutcome.passed,
                "The naive implementation passes this edge case, so its assertion can't detect the problem",
            );
        }
    }
}
