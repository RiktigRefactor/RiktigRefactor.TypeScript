import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { positionOf } from "../src/edits.js";
import { rename } from "../src/index.js";
import { changeOtherProjects, type ReadingLimits } from "../src/otherProjects.js";
import type { Position, Result } from "../src/protocol.js";
import { rename as renameInOneProject } from "../src/rename.js";
import { Workspace } from "../src/workspace.js";

const order = "export function total(price: number) {\n    return price * 2;\n}\n";
const testOfOrder = 'import { total } from "../src/order.js";\nif (total(1) !== 2) throw new Error("wrong");\n';

/** Renames `total` in `src`, in a repository where each other directory is a project too. */
function renameWith(t: TestContext, testFiles: Record<string, string>, limits?: ReadingLimits): Result {
    const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-projects-")));
    t.after(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });
    const tsconfig = '{ "compilerOptions": { "module": "nodenext", "strict": true, "types": [], "noEmit": true } }';
    fs.writeFileSync(path.join(root, "package.json"), '{ "type": "module" }');
    for (const [file, text] of Object.entries({ "src/order.ts": order, ...testFiles })) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), text);
        fs.writeFileSync(path.join(root, path.dirname(file), "tsconfig.json"), tsconfig);
    }
    const workspace = Workspace.fromTsconfig(path.join(root, "src", "tsconfig.json"));
    const request = { file: "order.ts", position: positionOf(order, order.indexOf("total")), newName: "sum" };
    if (!limits) return rename(workspace, { ...request, experimental: true });
    const run = (project: Workspace, cursor: { file: string; position: Position }) =>
        renameInOneProject(project, { ...request, ...cursor });
    return changeOtherProjects(workspace, renameInOneProject(workspace, request), run, limits);
}

function outcomeOf(result: Result): string {
    if (result.status === "success") return [...new Set(result.edits.map(({ file }) => file))].sort().join(" ");
    return `${result.reasons[0].code}: ${result.reasons[0].message}`;
}

const threeTests = { "a/order.test.ts": testOfOrder, "b/order.test.ts": testOfOrder, "c/order.test.ts": testOfOrder };

test("Within the limits, every project is changed", (t) => {
    const result = renameWith(t, threeTests, { projects: 3, filesOfProject: 2 });

    assert.equal(outcomeOf(result), "../a/order.test.ts ../b/order.test.ts ../c/order.test.ts order.ts");
});

test("With more projects than the tool reads, one that mentions the name is refused", (t) => {
    const result = renameWith(t, threeTests, { projects: 2, filesOfProject: 2 });

    assert.match(outcomeOf(result), /^import-not-resolved: \.\.\/c\/order\.test\.ts, .* more projects than the tool/);
});

test("A project with more files than the tool reads, one of which mentions the name, is refused", (t) => {
    const result = renameWith(t, { "a/order.test.ts": testOfOrder }, { projects: 20, filesOfProject: 1 });

    assert.match(outcomeOf(result), /^import-not-resolved: \.\.\/a\/order\.test\.ts, /);
});

test("A project that is too large, and mentions neither the name nor the module, changes nothing", (t) => {
    const files = { "a/one.ts": "export const one = 1;\n", "a/two.ts": "export const two = 2;\n" };

    assert.equal(outcomeOf(renameWith(t, files, { projects: 20, filesOfProject: 1 })), "order.ts");
});

test("With 21 other projects, more than the default limit, the rename is refused", (t) => {
    const files = Object.fromEntries(
        Array.from({ length: 21 }, (_, index) => [`p${index}/order.test.ts`, testOfOrder]),
    );

    assert.match(outcomeOf(renameWith(t, files)), /^import-not-resolved: .* more projects than the tool reads/);
});
