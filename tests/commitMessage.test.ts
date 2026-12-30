import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { admitWhatMayBreak, commitMessage } from "../src/commitMessage.js";
import { convertToInstanceMethod } from "../src/convertToInstanceMethod.js";
import { positionOf } from "../src/edits.js";
import { extractConstant } from "../src/extractConstant.js";
import { extractIife } from "../src/extractIife.js";
import { extractMethod } from "../src/extractMethod.js";
import { extractObjectFromArguments } from "../src/extractObjectFromArguments.js";
import { extractVariable } from "../src/extractVariable.js";
import { inlineFunction } from "../src/inlineFunction.js";
import { inlineVariable } from "../src/inlineVariable.js";
import {
    extractConstant as extractConstantInLibrary,
    moveStaticMember as moveStaticMemberInLibrary,
    refactoringNames,
    rename as renameInLibrary,
} from "../src/index.js";
import { introduceGuardClause } from "../src/introduceGuardClause.js";
import { makeMethodStatic } from "../src/makeMethodStatic.js";
import { moveStaticMember } from "../src/moveStaticMember.js";
import { moveToModule } from "../src/moveToModule.js";
import { moveToModuleLevel } from "../src/moveToModuleLevel.js";
import type { CommitMessage, Position, Result } from "../src/protocol.js";
import { removeDeadAssignment } from "../src/removeDeadAssignment.js";
import { removeUnusedImport } from "../src/removeUnusedImport.js";
import { currentToolEnvironment } from "../src/reportIssue.js";
import { refactorings } from "../src/refactorings.js";
import { rename } from "../src/rename.js";
import { runRequest } from "../src/request.js";
import { replaceDuplicateFunction } from "../src/replaceDuplicateFunction.js";
import { replaceParameterWithValue } from "../src/replaceParameterWithValue.js";
import { returnFromEachBranch } from "../src/returnFromEachBranch.js";
import { unrollLoop } from "../src/unrollLoop.js";
import { Workspace } from "../src/workspace.js";

interface Selected {
    workspace: Workspace;
    file: string;
    position: Position;
    start: Position;
    end: Position;
}

/** `/*|*\/` marks a cursor; `/*[*\/` and `/*]*\/` mark a range. A string is the whole of `main.ts`. */
function select(sources: string | Record<string, string>, root = "/project"): Selected {
    let files: Record<string, string>;
    if (typeof sources === "string") files = { "main.ts": sources };
    else files = sources;
    const unmarked = new Map<string, string>();
    let selection: { file: string; start: Position; end: Position } | undefined;
    for (const [file, text] of Object.entries(files)) {
        const start = text.search(/\/\*[|[]\*\//);
        if (start < 0) {
            unmarked.set(file, text);
            continue;
        }
        const withoutStart = text.replace(/\/\*[|[]\*\//, "");
        let end = withoutStart.indexOf("/*]*/");
        if (end < 0) end = start;
        const clean = withoutStart.replace("/*]*/", "");
        unmarked.set(file, clean);
        selection = { file, start: positionOf(clean, start), end: positionOf(clean, end) };
    }
    assert.ok(selection, "no selection marker");
    const workspace = Workspace.fromRelativeFiles(root, unmarked);
    return { workspace, ...selection, position: selection.start };
}

function commitOf(result: Result): CommitMessage {
    assert.equal(result.status, "success", JSON.stringify(result, undefined, 2));
    if (result.status !== "success") throw new Error("refused");
    return result.commit;
}

function subjectOf(result: Result): string {
    return commitOf(result).subject;
}

function renameTo(newName: string, sources: string | Record<string, string>) {
    const { workspace, file, position } = select(sources);
    return rename(workspace, { file, position, newName });
}

const toolTrailer = `Refactor-Tool: riktig-ts ${currentToolEnvironment().version}`;

/** The `Refactor:` line of the result's trailer. */
function refactorLineOf(result: Result): string {
    const [refactorLine, ...rest] = commitOf(result).trailer.split("\n");
    assert.deepEqual(rest, [toolTrailer]);
    return refactorLine;
}

test("Rename: the message", () => {
    const result = renameTo("total", "export class Order { /*|*/totl() { return 1; } }\nnew Order().totl();");

    assert.deepEqual(commitOf(result), {
        subject: ". r Rename `Order.totl` -> `Order.total`",
        body: "Behavior-preserving Rename across 1 file (2 references).",
        trailer: `Refactor: rename typescript main.ts:1:22 {"newName":"total"}\n${toolTrailer}`,
    });
});

test("Trailer: a range, and no options", () => {
    const { workspace, file, start, end } = select("export const x = /*[*/1 + 2/*]*/;");

    const result = extractIife(workspace, { file, start, end });

    assert.equal(refactorLineOf(result), "Refactor: extract-iife typescript main.ts:1:18-1:23");
});

test("Trailer: a cursor, and no options", () => {
    const { workspace, file, position } = select("function total() { return 1; }\nexport const x = /*|*/total();");

    const result = inlineFunction(workspace, { file, position });

    assert.equal(refactorLineOf(result), "Refactor: inline-function typescript main.ts:2:18");
});

test("Trailer: several options are sorted, with an allow option", () => {
    const { workspace, file, position } = select("export const /*|*/totl = 1;");

    const result = rename(workspace, {
        newName: "total",
        file,
        position,
        allowDynamicAccess: true,
    });

    assert.equal(
        refactorLineOf(result),
        'Refactor: rename typescript main.ts:1:14 {"allowDynamicAccess":true,"newName":"total"}',
    );
});

test("Trailer: a non-ASCII name, and characters that JSON does not require to escape", () => {
    const result = renameTo("été", "export const /*|*/summer = 1;");

    assert.equal(refactorLineOf(result), 'Refactor: rename typescript main.ts:1:14 {"newName":"été"}');
});

test("Trailer: a range with an option", () => {
    const result = extractConstantNamed("NAME", 'export const greeting = () => /*[*/"Ada"/*]*/;');

    assert.equal(refactorLineOf(result), 'Refactor: extract-constant typescript main.ts:1:31-1:36 {"newName":"NAME"}');
});

test("Trailer: the experimental opt-in is not an option in it", () => {
    const { workspace, file, position } = select("export const /*|*/totl = 1;");

    const result = renameInLibrary(workspace, { file, position, newName: "total", experimental: true });

    assert.equal(refactorLineOf(result), 'Refactor: rename typescript main.ts:1:14 {"newName":"total"}');
});

test("Trailer: an option given as false stays in", () => {
    const { workspace, file, position } = select("export const /*|*/totl = 1;");

    const result = rename(workspace, { file, position, newName: "total", allowDynamicAccess: false });

    assert.equal(
        refactorLineOf(result),
        'Refactor: rename typescript main.ts:1:14 {"allowDynamicAccess":false,"newName":"total"}',
    );
});

/** The `Refactor:` line for a request that keeps `total` and replaces `sum`, its duplicate in `main.ts`. */
function replaceDuplicateLine(keep: (directory: string) => object): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-ts-trailer-"));
    const tsconfig = path.join(directory, "tsconfig.json");
    fs.writeFileSync(tsconfig, JSON.stringify({ files: ["main.ts"] }));
    fs.writeFileSync(
        path.join(directory, "main.ts"),
        "function total() { return 1; }\nfunction sum() { return 1; }\nexport const x = sum() + total();\n",
    );

    const { result } = runRequest({
        refactoring: "replace-duplicate-method",
        workspace: tsconfig,
        location: { file: "main.ts", selectionPattern: "function (sum)" },
        options: { keep: keep(directory), experimental: true },
    });

    return refactorLineOf(result);
}

test("Trailer: a further location is as the request gave it, not as it was resolved", () => {
    const line = replaceDuplicateLine(() => ({ selectionPattern: "function (total)" }));

    assert.equal(
        line,
        'Refactor: replace-duplicate-method typescript main.ts:2:10 {"keep":{"selectionPattern":"function (total)"}}',
    );
});

test("Trailer: a file in an option is relative to the workspace root, also when given absolutely", () => {
    const line = replaceDuplicateLine((directory) => ({
        file: path.join(directory, "main.ts"),
        selectionPattern: "function (total)",
    }));

    assert.equal(
        line,
        'Refactor: replace-duplicate-method typescript main.ts:2:10 {"keep":{"file":"main.ts","selectionPattern":"function (total)"}}',
    );
});

test("Rename: a cursor on a use in another file names the definition", () => {
    const result = renameTo("total", {
        "order.ts": "export namespace Shop { export class Order { totl() { return 1; } } }",
        "main.ts": 'import { Shop } from "./order.js";\nnew Shop.Order()./*|*/totl();',
    });

    assert.equal(subjectOf(result), ". r Rename `Shop.Order.totl` -> `Shop.Order.total`");
    assert.equal(commitOf(result).body, "Behavior-preserving Rename across 2 files (2 references).");
});

test("Rename: a cursor on an imported name", () => {
    const result = renameTo("sum", {
        "order.ts": "export function total() { return 1; }",
        "main.ts": 'import { total } from "./order.js";\n/*|*/total();',
    });

    assert.equal(subjectOf(result), ". r Rename `total` -> `sum`");
});

test("Rename: a local of a function assigned to a const", () => {
    const result = renameTo("size", "export const total = () => { const count = 1; return /*|*/count; };");

    assert.equal(subjectOf(result), ". r Rename `total.count` -> `total.size`");
});

test("Rename: a parameter of a method", () => {
    const result = renameTo("factor", "export class Order { total(/*|*/rate: number) { return rate; } }");

    assert.equal(subjectOf(result), ". r Rename `Order.total.rate` -> `Order.total.factor`");
});

test("Rename: a parameter property belongs to the class, not the constructor", () => {
    const result = renameTo("factor", "export class Order { constructor(public /*|*/rate: number) {} }");

    assert.equal(subjectOf(result), ". r Rename `Order.rate` -> `Order.factor`");
});

test("Rename: a local of a constructor and of a setter", () => {
    const inConstructor = renameTo("b", "export class Order { constructor() { const /*|*/a = 1; a; } }");
    const inSetter = renameTo("b", "export class Order { set total(value: number) { const /*|*/a = value; a; } }");

    assert.equal(subjectOf(inConstructor), ". r Rename `Order.constructor.a` -> `Order.constructor.b`");
    assert.equal(subjectOf(inSetter), ". r Rename `Order.total.a` -> `Order.total.b`");
});

test("Rename: inside members with computed and string names, and anonymous default exports", () => {
    const local = "const /*|*/a = 1; return a;";
    const computed = renameTo("b", `export class Order { [Symbol.iterator]() { ${local} } }`);
    const quoted = renameTo("b", `export class Order { "grand total"() { ${local} } }`);
    const anonymousFunction = renameTo("b", `export default function () { ${local} }`);
    const anonymousClass = renameTo("b", `export default class { total() { ${local} } }`);

    assert.equal(subjectOf(computed), ". r Rename `Order[Symbol.iterator].a` -> `Order[Symbol.iterator].b`");
    assert.equal(subjectOf(quoted), '. r Rename `Order["grand total"].a` -> `Order["grand total"].b`');
    assert.equal(subjectOf(anonymousFunction), ". r Rename `default.a` -> `default.b`");
    assert.equal(subjectOf(anonymousClass), ". r Rename `default.total.a` -> `default.total.b`");
});

function extractConstantNamed(name: string, source: string) {
    const { workspace, file, start, end } = select(source);
    return extractConstant(workspace, { file, start, end, newName: name });
}

test("Extract Constant", () => {
    const result = extractConstantNamed("NAME", 'export const greeting = () => /*[*/"Ada"/*]*/;');

    assert.equal(subjectOf(result), ". r Extract Constant `NAME`");
    assert.equal(commitOf(result).body, "Behavior-preserving Extract Constant.");
});

function extractVariableNamed(newName: string, source: string) {
    const { workspace, file, start, end } = select(source);
    return extractVariable(workspace, { file, start, end, newName });
}

test("Extract Variable", () => {
    const result = extractVariableNamed("x", "export class Order { total(a: number) { return /*[*/a * 2/*]*/; } }");

    assert.equal(subjectOf(result), ". r Extract Variable `x` in `Order.total`");
});

test("Extract Variable: at module level there is no enclosing name", () => {
    const result = extractVariableNamed("x", "const a = 1;\nconsole.log(/*[*/a * 2/*]*/);\nexport {};");

    assert.equal(subjectOf(result), ". r Extract Variable `x`");
});

function extractIifeFrom(source: string) {
    const { workspace, file, start, end } = select(source);
    return extractIife(workspace, { file, start, end });
}

test("Extract IIFE", () => {
    const result = extractIifeFrom("export class Order { total(a: number) { return /*[*/a * 2/*]*/; } }");

    assert.equal(subjectOf(result), ". r Extract IIFE in `Order.total`");
    assert.equal(commitOf(result).body, "Behavior-preserving Extract IIFE.");
});

test("Extract IIFE: at module level", () => {
    const result = extractIifeFrom("export const x = /*[*/1 + 2/*]*/;");

    assert.equal(subjectOf(result), ". r Extract IIFE");
});

function extractMethodNamed(newName: string, source: string) {
    const { workspace, file, start, end } = select(source);
    return extractMethod(workspace, { file, start, end, newName });
}

test("Extract Method: a new module-level function", () => {
    const result = extractMethodNamed(
        "computeTax",
        "export class Order { total(a: number) { return /*[*/a * 2/*]*/; } }",
    );

    assert.equal(subjectOf(result), ". r Extract Method `computeTax` from `Order.total`");
    assert.equal(commitOf(result).body, "Behavior-preserving Extract Method.");
});

test("Extract Method: a new static # method is qualified by its class", () => {
    const result = extractMethodNamed(
        "computeTax",
        "export class Order { rate = 2; total(a: number) { return /*[*/a * this.rate/*]*/; } }",
    );

    assert.equal(subjectOf(result), ". r Extract Method `Order.#computeTax` from `Order.total`");
});

test("Extract Object from Arguments", () => {
    const { workspace, file, position } = select(
        "export namespace Order { function /*|*/add(amount: number, currency: string) { return amount + currency; }\n" +
            'add(1, "EUR"); }',
    );

    const result = extractObjectFromArguments(workspace, {
        file,
        position,
        typeName: "Money",
        parameters: ["amount", "currency"],
    });

    assert.equal(subjectOf(result), ". r Extract Object `Money` from Arguments of `Order.add`");
});

test("Inline Function: a cursor on the call", () => {
    const { workspace, file, position } = select("function total() { return 1; }\nexport const x = /*|*/total();");

    const result = inlineFunction(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Inline Function `total`");
});

test("Make Static", () => {
    const { workspace, file, position } = select(
        "export class Order { /*|*/total() { return 1; } }\nnew Order().total();",
    );

    const result = makeMethodStatic(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Make Static `Order.total`");
    assert.equal(commitOf(result).body, "Behavior-preserving Make Method Static across 1 file (1 reference).");
});

test("Make Instance: names the receiver's type, from a cursor on a call", () => {
    const { workspace, file, position } = select(
        "class Order { x = 1; }\nfunction total(order: Order) { return order.x; }\n/*|*/total(new Order());\nexport {};",
    );

    const result = convertToInstanceMethod(workspace, { file, position, receiver: "order" });

    assert.equal(subjectOf(result), ". r Make Instance `total` on `Order`");
    assert.equal(commitOf(result).body, "Behavior-preserving Convert to Instance Method.");
});

test("Move a static member: a cursor on a use in another file", () => {
    const { workspace, file, position } = select({
        "order.ts":
            "export class Pricing {}\nexport class Order { static tax() { return 1; } static due() { return Pricing; } }",
        "main.ts":
            'import { Order, Pricing } from "./order.js";\nexport const x = () => Order./*|*/tax();\nexport const y = Pricing;',
    });

    const result = moveStaticMember(workspace, { file, position, target: "order.ts#Pricing" });

    assert.equal(subjectOf(result), ". r Move `Order.tax` -> `Pricing.tax`");
});

test("Replace Duplicate Method with Call", () => {
    const { workspace, file, position } = select(
        "function total() { return 1; }\nfunction /*|*/sum() { return 1; }\nexport const x = sum() + total();",
    );

    const result = replaceDuplicateFunction(workspace, { file, position, keep: "total" });

    assert.equal(subjectOf(result), ". r Replace Duplicate `sum` with `total`");
    assert.equal(commitOf(result).body, "Behavior-preserving Replace Duplicate Method with Call.");
});

test("Replace Parameter with Value: a cursor on a use", () => {
    const { workspace, file, position } = select(
        "export namespace Order { function total(rate: number) { return /*|*/rate * 2; }\ntotal(3); }",
    );

    const result = replaceParameterWithValue(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Replace Parameter `rate` of `Order.total` with Value");
});

test("Return from Each Branch", () => {
    const { workspace, file, position } = select(`export class Order { total(a: boolean) {
    let x = 0;
    if (a) {
        x = 1;
    } else {
        x = 2;
    }
    return /*|*/x;
} }`);

    const result = returnFromEachBranch(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Return from Each Branch in `Order.total`");
});

test("Unroll Loop", () => {
    const { workspace, file, position } = select(`export class Order { total() {
    let sum = 0;
    /*|*/for (const n of [1, 2]) {
        sum += n;
    }
    return sum;
} }`);

    const result = unrollLoop(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Unroll Loop in `Order.total`");
});

test("Inline Variable: a cursor on a use", () => {
    const { workspace, file, position } = select("export class Order { total() { const x = 1; return /*|*/x + 1; } }");

    const result = inlineVariable(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Inline Variable `x` in `Order.total`");
});

test("Remove Dead Assignment", () => {
    const { workspace, file, position } = select("export class Order { total() { let x = 0; /*|*/x = 1; return 2; } }");

    const result = removeDeadAssignment(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Remove Dead Assignment `x` in `Order.total`");
});

test("Remove Unused Import", () => {
    const { workspace, file, position } = select({
        "order.ts": "export const x = 1;\nexport const y = 2;",
        "main.ts": 'import { /*|*/x, y } from "./order.js";\nconsole.log(y);',
    });

    const result = removeUnusedImport(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Remove Unused Import `x`");
});

test("Introduce Guard Clause", () => {
    const { workspace, file, position } = select(`export class Order { total(a: boolean) {
    /*|*/if (a) {
        console.log(1);
    }
} }`);

    const result = introduceGuardClause(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Introduce Guard Clause in `Order.total`");
    assert.equal(commitOf(result).body, "Behavior-preserving Introduce Guard Clause.");
});

test("Move to Module", (t) => {
    // Imports resolve against the disk, so the target module has to exist there.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "riktig-"));
    t.after(() => {
        fs.rmSync(root, { recursive: true });
    });
    const target = "export const y = 1;";
    fs.writeFileSync(path.join(root, "target.ts"), target);
    const { workspace, file, position } = select(
        {
            "main.ts": 'import { y } from "./target.js";\nfunction /*|*/f() { return 1; }\nexport const x = f() + y;',
            "target.ts": target,
        },
        root,
    );

    const result = moveToModule(workspace, { file, position, target: "target.ts" });

    assert.equal(subjectOf(result), ". r Move `f` to Module `target.ts`");
});

test("Move to Module Level", () => {
    const { workspace, file, position } = select(
        "export function run() { function /*|*/f() { return 1; }\nreturn f(); }",
    );

    const result = moveToModuleLevel(workspace, { file, position });

    assert.equal(subjectOf(result), ". r Move `run.f` to Module Level");
});

/** An example of each `allow…` option: one where the result relies on it, and one where it changes nothing. */
const allowOptionExamples: Record<string, { needed: () => Result; warned: string; notNeeded: () => Result }> = {
    allowCallerInfoChanges: {
        needed: () => {
            const { workspace, file, position } = select({
                "main.ts": "export class Order { static /*|*/here() { return __filename; } }",
                "pricing.ts": "export class Pricing {}",
                "globals.d.ts": "declare const __filename: string;",
            });
            const request = { file, position, target: "pricing.ts#Pricing", experimental: true };
            return moveStaticMemberInLibrary(workspace, { ...request, allowCallerInfoChanges: true });
        },
        warned: "caller-info-would-change, visible-outside-workspace",
        notNeeded: () => {
            const { workspace, file, start, end } = select('export const greeting = () => /*[*/"Ada"/*]*/;');
            return extractConstantInLibrary(workspace, {
                file,
                start,
                end,
                newName: "NAME",
                allowCallerInfoChanges: true,
                experimental: true,
            });
        },
    },
    allowDynamicAccess: {
        needed: () =>
            renameWithDynamicAccess('export const box = { /*|*/totl: 1 };\nconsole.log((box as any)["totl"]);'),
        warned: "dynamic-access-possible, string-names-symbol, visible-outside-workspace",
        notNeeded: () => renameWithDynamicAccess("export {};\nconst /*|*/totl = 1;"),
    },
};

function renameWithDynamicAccess(source: string): Result {
    const { workspace, file, position } = select(source);
    return renameInLibrary(workspace, {
        file,
        position,
        newName: "total",
        allowDynamicAccess: true,
        experimental: true,
    });
}

test("Every allow option of every refactoring has an example here", () => {
    const allowOptions = refactoringNames
        .flatMap((name) => refactorings[name].options.map((option) => option.name))
        .filter((name) => name.startsWith("allow"));

    assert.deepEqual([...new Set(allowOptions)].sort(), Object.keys(allowOptionExamples).sort());
});

for (const [option, { needed, warned, notNeeded }] of Object.entries(allowOptionExamples)) {
    test(`A result that relied on ${option} is \`! r\`, and says so`, () => {
        const { subject, body } = commitOf(needed());

        assert.match(subject, /^! r /);
        assert.doesNotMatch(body, /Behavior-preserving/);
        assert.equal(body.split("\n")[1], `Behavior may change: relied on ${option}; warned ${warned}.`);
    });

    test(`${option} that was given but not needed changes nothing`, () => {
        const { subject, body } = commitOf(notNeeded());

        assert.match(subject, /^\. r /);
        assert.match(body, /^Behavior-preserving [^\n]*$/);
    });
}

test("Relied on: the whole message", () => {
    const result = allowOptionExamples.allowDynamicAccess.needed();

    assert.deepEqual(commitOf(result), {
        subject: "! r Rename `box.totl` -> `box.total`",
        body: "Rename across 1 file (1 reference).\nBehavior may change: relied on allowDynamicAccess; warned dynamic-access-possible, string-names-symbol, visible-outside-workspace.",
        trailer: `Refactor: rename typescript main.ts:1:22 {"allowDynamicAccess":true,"newName":"total"}\n${toolTrailer}`,
    });
});

test("Warned only that code outside the workspace may be affected: the whole message", () => {
    const { workspace, file, position } = select("export function /*|*/totl() {}\nexport class Order { totl = totl; }");
    const result = renameInLibrary(workspace, { file, position, newName: "total", experimental: true });

    assert.deepEqual(commitOf(result), {
        subject: ". r Rename `totl` -> `total`",
        body: "Behavior-preserving Rename across 1 file (2 references).\nCode outside the workspace may be affected: warned visible-outside-workspace.",
        trailer: `Refactor: rename typescript main.ts:1:17 {"newName":"total"}\n${toolTrailer}`,
    });
});

test("A warning about a lost comment leaves the message as it is", () => {
    const run = (): Result => {
        const commit = commitMessage("Fake", "Fake", "Refactor: fake");
        const warnings = [{ code: "comment-lost" as const, message: "A comment is dropped." }];
        return { status: "success", workspaceRoot: "/project", edits: [], warnings, commit };
    };

    assert.equal(commitOf(admitWhatMayBreak(run(), {}, run)).subject, ". r Fake");
});

test("Each warning code is named once, in alphabetical order", () => {
    const run = (): Result => {
        const commit = commitMessage("Fake", "Fake", "Refactor: fake");
        const codes = ["visible-outside-workspace", "string-names-symbol", "visible-outside-workspace"] as const;
        const warnings = codes.map((code) => ({ code, message: "" }));
        return { status: "success", workspaceRoot: "/project", edits: [], warnings, commit };
    };

    assert.equal(
        commitOf(admitWhatMayBreak(run(), {}, run)).body,
        "Fake.\nBehavior may change: warned string-names-symbol, visible-outside-workspace.",
    );
});

interface TwoOptions {
    allowFirst?: boolean;
    allowSecond?: boolean;
}

/** No refactoring has two `allow…` options yet, so this stands in for one that would. */
function bodyWithTwoOptions(isAccepted: (request: TwoOptions) => boolean): string {
    const run = (request: TwoOptions): Result => {
        if (!isAccepted(request)) return { status: "refused", workspaceRoot: "/project", reasons: [] };
        const commit = commitMessage("Fake", "Fake", "Refactor: fake");
        return { status: "success", workspaceRoot: "/project", edits: [], warnings: [], commit };
    };
    const request = { allowFirst: true, allowSecond: true };
    return commitOf(admitWhatMayBreak(run(request), request, run)).body;
}

test("Two allow options: only the one that was needed is named", () => {
    const body = bodyWithTwoOptions(({ allowSecond }) => allowSecond === true);

    assert.equal(body, "Fake.\nBehavior may change: relied on allowSecond.");
});

test("Two allow options: both needed", () => {
    const body = bodyWithTwoOptions(({ allowFirst, allowSecond }) => allowFirst === true && allowSecond === true);

    assert.equal(body, "Fake.\nBehavior may change: relied on allowFirst, allowSecond.");
});

test("Two allow options that cover for each other are both named", () => {
    const body = bodyWithTwoOptions(({ allowFirst, allowSecond }) => allowFirst === true || allowSecond === true);

    assert.equal(body, "Fake.\nBehavior may change: relied on allowFirst, allowSecond.");
});

test("Two allow options, neither needed", () => {
    assert.equal(
        bodyWithTwoOptions(() => true),
        "Behavior-preserving Fake.",
    );
});
