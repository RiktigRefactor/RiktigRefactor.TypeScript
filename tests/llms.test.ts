import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

const repositoryRoot = path.resolve(__dirname, "../..");
const ownFiles = "https://raw.githubusercontent.com/RiktigRefactor/RiktigRefactor.TypeScript/main/";

test("llms.txt links to the raw text of files that exist", () => {
    const text = fs.readFileSync(path.join(repositoryRoot, "llms.txt"), "utf8");
    const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, link]) => link);
    assert.ok(links.length > 0);
    for (const link of links) {
        assert.ok(link.startsWith("https://raw.githubusercontent.com/"), link);
        if (link.startsWith(ownFiles))
            assert.ok(fs.existsSync(path.join(repositoryRoot, link.slice(ownFiles.length))), link);
    }
});
