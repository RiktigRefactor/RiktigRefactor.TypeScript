import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.js";
import { refusals, warnings, type CodeExplanation } from "../src/codes.js";
import { explainableCodes, explainCode } from "../src/explain.js";
import { RefusalCodes } from "../src/protocol.js";

const repositoryRoot = path.resolve(__dirname, "../..");

function run(argv: string[]) {
    let out = "";
    let err = "";
    const exitCode = main(argv, { out: (text) => (out += text), err: (text) => (err += text) });
    return { exitCode, out, err };
}

test("every code has a meaning and a next step", () => {
    for (const code of [...RefusalCodes, ...Object.keys(warnings)]) {
        const guidance = explainCode(code);
        assert.ok(guidance, code);
        assert.ok(guidance.meaning.length > 30, code);
        assert.ok(guidance.nextSteps.length > 0, code);
    }
});

test("every code that the source can put in a result is in the list", () => {
    const sources = fs.readdirSync(path.join(repositoryRoot, "src"));
    for (const file of sources) {
        const text = fs.readFileSync(path.join(repositoryRoot, "src", file), "utf8");
        for (const [, code] of text.matchAll(/(?:code: |new Refusal\(\s*|refuse\(\s*workspace,\s*)"([a-z-]+)"/g)) {
            assert.ok(explainableCodes.includes(code), `${file}: ${code}`);
        }
    }
});

test("refusal-codes.md lists the codes and their summaries", () => {
    const document = fs.readFileSync(path.join(repositoryRoot, "refusal-codes.md"), "utf8").replaceAll("\r\n", "\n");
    const rows = (explanations: Record<string, CodeExplanation>) =>
        Object.entries(explanations)
            .map(([code, { summary }]) => `| \`${code}\` | ${summary} |`)
            .join("\n");
    const table = (explanations: Record<string, CodeExplanation>) =>
        `| Code | Meaning |\n| --- | --- |\n${rows(explanations)}\n`;
    assert.ok(document.includes(`## Refusals\n\n${table(refusals)}\n## Warnings\n\n${table(warnings)}`));
});

test("explain-refusal prints the guidance, as text or JSON", () => {
    const text = run(["explain-refusal", "contains-await"]);
    assert.equal(text.exitCode, 0, text.err);
    assert.match(text.out, /^contains-await\n\n.*await.*\n\nNext steps:\n- /s);
    const json = run(["explain-refusal", "contains-await", "--json"]);
    assert.deepEqual(JSON.parse(json.out), explainCode("contains-await"));
});

test("explain-refusal of an unknown code lists the codes", () => {
    const result = run(["explain-refusal", "no-such-code"]);
    assert.equal(result.exitCode, 2);
    assert.match(result.err, /no-symbol, /);
    assert.doesNotMatch(result.err, /This is a bug/);
});
