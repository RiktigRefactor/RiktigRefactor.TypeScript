import assert from "node:assert/strict";
import { test } from "node:test";
import { positionOf } from "../src/edits.js";
import { extractConstant, extractObjectFromArguments, extractVariable } from "../src/index.js";
import type { Result } from "../src/protocol.js";
import { Workspace } from "../src/workspace.js";

/** A request to act on the last occurrence of `selected` in `main.tsx`. */
function select(source: string, selected: string) {
    const workspace = Workspace.fromRelativeFiles("/project", new Map([["main.tsx", source]]));
    const start = source.lastIndexOf(selected);
    const range = {
        file: "main.tsx",
        start: positionOf(source, start),
        end: positionOf(source, start + selected.length),
        experimental: true,
    };
    return { workspace, range };
}

function refusalCodeOf(result: Result): string {
    if (result.status !== "refused") return result.status;
    return result.reasons[0].code;
}

for (const newName of ["1größe", "grö ße"]) {
    test(`\`${newName}\` is not a name for a variable, a constant or a type`, () => {
        const literal = select("export const x = 1;", "1");
        const call = select("function add(a: number) { return a; }\nexport const x = add(1);", "add");
        const atCall = { file: "main.tsx", position: call.range.start, experimental: true };

        const results = [
            extractVariable(literal.workspace, { ...literal.range, newName }),
            extractConstant(literal.workspace, { ...literal.range, newName }),
            extractObjectFromArguments(call.workspace, { ...atCall, parameters: ["a"], typeName: newName }),
        ];

        assert.deepEqual(results.map(refusalCodeOf), [
            "invalid-identifier",
            "invalid-identifier",
            "invalid-identifier",
        ]);
    });
}

test("A JSX factory with a letter outside ASCII, named by a comment, is not hidden by a new constant", () => {
    const { workspace, range } = select("/** @jsx größe.h */\nexport const v = <div />;\nexport const x = 1;", "1");

    const result = extractConstant(workspace, { ...range, newName: "größe" });

    assert.equal(refusalCodeOf(result), "runtime-protocol-name");
});
