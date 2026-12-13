import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { applyProtocolEdits, positionOf } from "../src/edits.js";
import { extractMethod } from "../src/extractMethod.js";
import { Workspace } from "../src/workspace.js";
import { compileAndRun } from "./programRunner.js";

// A differential test: it extracts many selections of every case input, runs the program before and after,
// and fails when an extraction that succeeded changed what the program does, or when the tool crashed.
// It is slow, so it runs only when RIKTIG_FUZZ_EXTRACT_METHOD=1.
// RIKTIG_FUZZ_CASES limits it to case directories whose path contains that text,
// and RIKTIG_FUZZ_EXTRACTIONS_PER_CASE caps the successful extractions it runs per input (default 40).

const enabled = process.env.RIKTIG_FUZZ_EXTRACT_METHOD === "1";
const caseFilter = process.env.RIKTIG_FUZZ_CASES ?? "";
const extractionsPerCase = Number(process.env.RIKTIG_FUZZ_EXTRACTIONS_PER_CASE ?? "40");
const newName = "fuzzExtracted";
const casesRoot = path.resolve(__dirname, "../../tests/cases");
const markers = ["/*|*/", "/*[*/", "/*]*/"];

function caseInputDirectories(directory: string): string[] {
    if (fs.existsSync(path.join(directory, "case.json"))) return [path.join(directory, "input")];
    return fs
        .readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name))
        .flatMap((entry) => caseInputDirectories(path.join(directory, entry.name)));
}

function readInputWithoutMarkers(directory: string): Map<string, string> {
    const files = new Map<string, string>();
    for (const entry of fs.readdirSync(directory, { withFileTypes: true, recursive: true })) {
        if (!entry.isFile()) continue;
        const absolute = path.join(entry.parentPath, entry.name);
        let text = fs.readFileSync(absolute, "utf8");
        for (const marker of markers) text = text.replace(marker, "");
        files.set(path.relative(directory, absolute).replace(/\\/g, "/"), text);
    }
    return files;
}

/** Ranges of every expression and every run of up to three statements of a block, inside function bodies. */
function candidateRanges(sourceFile: ts.SourceFile): [number, number][] {
    const ranges: [number, number][] = [];
    const visit = (node: ts.Node, insideFunction: boolean) => {
        if (insideFunction) {
            if (ts.isExpression(node)) ranges.push([node.getStart(sourceFile), node.getEnd()]);
            if (ts.isBlock(node) || ts.isCaseClause(node) || ts.isDefaultClause(node)) {
                const statements = node.statements;
                for (let first = 0; first < statements.length; first++)
                    for (let last = first; last < Math.min(first + 3, statements.length); last++)
                        ranges.push([statements[first].getStart(sourceFile), statements[last].getEnd()]);
            }
        }
        const entersFunction = ts.isFunctionLike(node) && "body" in node && node.body !== undefined;
        ts.forEachChild(node, (child) => {
            visit(child, insideFunction || entersFunction);
        });
    };
    visit(sourceFile, false);
    const seen = new Set<string>();
    return ranges.filter(([start, end]) => {
        const key = `${start}:${end}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

for (const inputDirectory of enabled ? caseInputDirectories(casesRoot) : []) {
    const caseName = path.relative(casesRoot, path.dirname(inputDirectory)).replace(/\\/g, "/");
    if (!caseName.includes(caseFilter)) continue;
    if (!fs.existsSync(path.join(inputDirectory, "main.ts"))) continue;
    test(`Extract Method keeps the behavior of selections in ${caseName}`, () => {
        const files = readInputWithoutMarkers(inputDirectory);
        const workspace = Workspace.fromRelativeFiles(inputDirectory, files);
        if (!compileAndRun(workspace).passed) return;
        const problems: string[] = [];
        let extractions = 0;
        for (const [fileName, text] of files) {
            if (!/\.tsx?$/.test(fileName)) continue;
            const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
            for (const [start, end] of candidateRanges(sourceFile)) {
                if (extractions >= extractionsPerCase) break;
                const request = { file: fileName, start: positionOf(text, start), end: positionOf(text, end), newName };
                const description = `${fileName} ${JSON.stringify(text.slice(start, end)).slice(0, 120)}`;
                let result;
                try {
                    result = extractMethod(workspace, request);
                } catch (error) {
                    problems.push(`crashed on ${description}: ${(error as Error).stack}`);
                    continue;
                }
                if (result.status !== "success") continue;
                extractions++;
                const output = workspace.withChangedFiles(applyProtocolEdits(workspace, result.edits));
                const outcome = compileAndRun(output);
                if (!outcome.passed)
                    problems.push(
                        `changed behavior on ${description}:\n${outcome.failure}\n${output.files.get(workspace.absolutePath(fileName))}`,
                    );
            }
        }
        assert.deepEqual(problems, []);
    });
}
