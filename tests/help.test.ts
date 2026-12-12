import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { test } from "node:test";
import { verify } from "approvals";

const repositoryRoot = path.resolve(__dirname, "../..");
const cliEntryPoint = path.join(repositoryRoot, "dist", "src", "cli.js");

function runCli(...args: string[]): string {
    const result = spawnSync(process.execPath, [cliEntryPoint, ...args], { encoding: "utf8" });
    const output = (result.stdout + result.stderr).replaceAll("\r\n", "\n");
    return `$ riktig-ts ${args.join(" ")}\n${output}[exit ${result.status}]\n`;
}

test("can start: --help prints the usage", () => {
    verify(path.join(repositoryRoot, "tests"), "help", runCli("--help"), { reporters: ["nodediff"] });
});
