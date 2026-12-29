#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { refactoringNames, refactorings, type RefactoringName } from "./refactorings.js";
import { refusalWithoutOptIn, runRequest, type Request } from "./request.js";
import type { RequestedLocation } from "./selectionPattern.js";
import { unifiedDiff } from "./diff.js";
import { explainCode, formatGuidance, unknownCodeMessage } from "./explain.js";
import { toTextEdits } from "./edits.js";
import { installInstructionsFrom } from "./installInstructions.js";
import type { Position, Result, SuccessResult, Warning } from "./protocol.js";
import { currentDoctorContext, doctorCommand } from "./doctor.js";
import { startCheckingForNewerVersion } from "./newerVersion.js";
import { crashNotice, currentToolEnvironment, issueDraft, type ToolEnvironment } from "./reportIssue.js";
import { writeEdits } from "./writeEdits.js";
import { commitFiles, refusalBeforeApplying } from "./gitCommit.js";
import { RequestError, Workspace } from "./workspace.js";

export interface Output {
    out(text: string): void;
    err(text: string): void;
}

const usage = `Usage:
  riktig-ts skill
      Prints the instructions for AI agents (SKILL.md). AI agents: run this before using the tool.

  riktig-ts install
      Prints instructions for an AI agent to install a riktig-ts skill. Installs nothing itself.

  riktig-ts report-issue
      Prints a draft issue to fill in and file. It sends nothing.

  riktig-ts mcp
      Runs an MCP server on stdin and stdout, until stdin ends.

  riktig-ts explain-refusal CODE [--json]
      Says what a refusal or warning code means, and what to do about it.

  riktig-ts doctor [--workspace tsconfig.json] [--json]
      Checks whether the tool can refactor in a workspace. It changes nothing.

  riktig-ts rename --workspace tsconfig.json --file src/foo.ts --at 12:5 --new-name count [--allow-dynamic-access] --experimental [--apply] [--commit] [--json]
  riktig-ts extract-iife --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --experimental [--apply] [--commit] [--json]
  riktig-ts extract-method --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name computeTotal --experimental [--apply] [--commit] [--json]
  riktig-ts make-method-static --workspace tsconfig.json --file src/foo.ts --at 12:5 [--receiver-name order] --experimental [--apply] [--commit] [--json]
  riktig-ts move-static-member --workspace tsconfig.json --file src/foo.ts --at 12:5 --target src/pricing.ts#Pricing [--allow-caller-info-changes] --experimental [--apply] [--commit] [--json]

  riktig-ts extract-variable --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name subtotal --experimental [--apply] [--commit] [--json]
  riktig-ts extract-constant --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name TAX_RATE --experimental [--apply] [--commit] [--json]
  riktig-ts inline-variable --workspace tsconfig.json --file src/foo.ts --at 12:11 --experimental [--apply] [--commit] [--json]
  riktig-ts remove-unused-import --workspace tsconfig.json --file src/foo.ts --at 1:10 --experimental [--apply] [--commit] [--json]
  riktig-ts introduce-guard-clause --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts move-to-module-level --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts remove-dead-assignment --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts replace-parameter-with-value --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts return-from-each-branch --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts unroll-loop --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts convert-to-instance-method --workspace tsconfig.json --file src/foo.ts --at 12:10 --receiver order --experimental [--apply] [--commit] [--json]
  riktig-ts move-to-module --workspace tsconfig.json --file src/foo.ts --at 12:10 --target src/pricing.ts [--allow-caller-info-changes] --experimental [--apply] [--commit] [--json]
  riktig-ts inline-function --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--commit] [--json]
  riktig-ts extract-object-from-arguments --workspace tsconfig.json --file src/foo.ts --at 12:10 --parameters price,qty --type-name QuoteLine --experimental [--apply] [--commit] [--json]
  riktig-ts replace-duplicate-method --workspace tsconfig.json --file src/foo.ts --at 12:10 --keep-at 3:10 [--keep-file src/foo.ts] --experimental [--apply] [--commit] [--json]
  riktig-ts change-comment --workspace tsconfig.json --file src/foo.ts --from 12:5 --to 13:20 --new-text "// Sorted by date." --experimental [--apply] [--commit] [--json]
  riktig-ts remove-comment --workspace tsconfig.json --file src/foo.ts --from 12:5 --to 13:20 --experimental [--apply] [--commit] [--json]

Every refactoring is experimental, so each one also needs --experimental.
Positions are line:column, 1-based; columns count Unicode scalar values.
--to is the position just after the selection.
--selection-pattern REGEX checks the location: it must match the whole selection, or the identifier or keyword
at the cursor; with one capturing group, the group is what is acted on. Leave out --at, --from and --to to let
a pattern with a group find the place. --range 12:19-12:30 is the same as --from and --to.
--keep-selection-pattern does the same for --keep-at.
--new-text - reads the new comment from stdin, as UTF-8.
Without --apply, prints a unified diff. With --json, prints the protocol result instead.
--commit implies --apply, then commits only the edited files, with the message of --commit-message.
--commit-message also prints a commit message for the change, or with --json adds it to the result as \`commit\`.
Exit codes: 0 success, 1 refused, 2 error, 3 --commit applied the change but git made no commit.

AI agents: run \`riktig-ts skill\` before using this tool.`;

class UsageError extends Error {}

/** The command-line options that are not a refactoring's own. */
const commonOptions = {
    workspace: { type: "string" },
    file: { type: "string" },
    at: { type: "string" },
    from: { type: "string" },
    to: { type: "string" },
    range: { type: "string" },
    "selection-pattern": { type: "string" },
    apply: { type: "boolean" },
    json: { type: "boolean" },
    "commit-message": { type: "boolean" },
    commit: { type: "boolean" },
    experimental: { type: "boolean" },
} as const;

/** Flags of further locations; `--keep NAME` is the older form of `--keep-at`. */
const keepFlags = ["keep", "keep-at", "keep-file", "keep-selection-pattern"];

type Values = Record<string, string | boolean | undefined>;

/** `newName` is `--new-name`. */
function flagOf(optionName: string) {
    return optionName.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`);
}

function parseRefactoringArguments(args: readonly string[]): Values {
    const options: Record<string, { type: "string" | "boolean" }> = { ...commonOptions };
    for (const name of refactoringNames) {
        for (const option of refactorings[name].options) {
            if (option.type === "location") {
                for (const flag of keepFlags) options[flag] = { type: "string" };
            } else {
                options[flagOf(option.name)] = { type: option.type === "boolean" ? "boolean" : "string" };
            }
        }
    }
    return parseArgs({ args: [...args], options }).values as Values;
}

function parsePosition(text: string | boolean | undefined, option: string): Position {
    const match = /^(\d+):(\d+)$/.exec(String(text ?? ""));
    if (!match) throw new UsageError(`--${option} needs a position written as line:column.`);
    return { line: Number(match[1]), column: Number(match[2]) };
}

function required(values: Values, option: string): string {
    const value = values[option];
    if (typeof value !== "string" || value === "") throw new UsageError(`--${option} is required.`);
    return value;
}

function locationFrom(values: Values, kind: "cursor" | "range"): RequestedLocation {
    const location: RequestedLocation = { file: required(values, "file") };
    const selectionPattern = values["selection-pattern"];
    if (typeof selectionPattern === "string") location.selectionPattern = selectionPattern;
    const given = ["at", "from", "to", "range"].filter((flag) => values[flag] !== undefined);
    // The pattern alone gives the location.
    if (given.length === 0 && location.selectionPattern !== undefined) return location;
    let accepted = ["from", "to", "range"];
    if (kind === "cursor") accepted = ["at"];
    const unwanted = given.find((flag) => !accepted.includes(flag));
    if (unwanted) throw new UsageError(`--${unwanted} is not how this refactoring takes its location.`);
    if (kind === "cursor") {
        location.start = parsePosition(values.at, "at");
    } else if (values.range !== undefined) {
        if (values.from !== undefined || values.to !== undefined)
            throw new UsageError("Give the range with --range or with --from and --to, not both.");
        const [start, end, ...rest] = String(values.range).split("-");
        if (rest.length > 0) throw new UsageError("--range needs two positions, written as line:column-line:column.");
        location.start = parsePosition(start, "range");
        location.end = parsePosition(end, "range");
    } else {
        location.start = parsePosition(values.from, "from");
        location.end = parsePosition(values.to, "to");
    }
    return location;
}

/** `--keep-at` or `--keep-selection-pattern`, with `--keep-file`; or the older `--keep NAME`. */
function keepFrom(values: Values): Partial<RequestedLocation> | string {
    const [name, at, file, pattern] = keepFlags.map((flag) => values[flag] as string | undefined);
    if (name !== undefined) {
        if (at === undefined && file === undefined && pattern === undefined) return name;
        throw new UsageError("Give the function to keep with --keep-at or with --keep, not both.");
    }
    const keep: Partial<RequestedLocation> = {};
    if (file !== undefined) keep.file = file;
    if (pattern !== undefined) keep.selectionPattern = pattern;
    if (at !== undefined || pattern === undefined) keep.start = parsePosition(at, "keep-at");
    return keep;
}

/** Not every shell can give an argument of several lines. */
function readStandardInput(): string {
    const bytes = fs.readFileSync(process.stdin.fd);
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        throw new UsageError("The text on stdin is not UTF-8.");
    }
}

function requestFrom(name: RefactoringName, tsconfig: string, values: Values): Request {
    const refactoring = refactorings[name];
    const location = locationFrom(values, refactoring.location);
    const options: Record<string, unknown> = { experimental: true };
    const flags = new Set<string>(Object.keys(commonOptions));
    for (const option of refactoring.options) {
        const flag = flagOf(option.name);
        if (option.type === "location") {
            for (const keepFlag of keepFlags) flags.add(keepFlag);
            options[option.name] = keepFrom(values);
            continue;
        }
        flags.add(flag);
        const value = values[flag];
        if (option.required && !(option.type === "text" && value === "")) required(values, flag);
        if (value === undefined) continue;
        if (option.type === "string-list") options[option.name] = String(value).split(",");
        else if (option.type === "text" && value === "-") options[option.name] = readStandardInput();
        else options[option.name] = value;
    }
    const unwanted = Object.keys(values).find((flag) => !flags.has(flag));
    if (unwanted) throw new UsageError(`--${unwanted} is not an option of ${name}.`);
    return { refactoring: name, workspace: tsconfig, location, options };
}

export function main(
    argv: readonly string[],
    output: Output,
    environment: () => ToolEnvironment = currentToolEnvironment,
): number {
    try {
        const [command, ...rest] = argv;
        if (command === "--help" || command === "-h" || command === "help") {
            output.out(`${usage}\n`);
            return 0;
        }
        if (command === "skill") {
            output.out(fs.readFileSync(path.join(__dirname, "..", "..", "SKILL.md"), "utf8"));
            return 0;
        }
        if (command === "install") {
            output.out(installInstructionsFrom(fs.readFileSync(path.join(__dirname, "..", "..", "SKILL.md"), "utf8")));
            return 0;
        }
        if (command === "report-issue") {
            output.out(issueDraft(environment()));
            return 0;
        }
        if (command === "explain-refusal") return explainRefusalCommand(rest, output);
        if (command === "mcp") throw new UsageError("Usage: riktig-ts mcp takes no arguments.");
        const values = parseRefactoringArguments(rest);
        const name = refactoringNames.find((candidate) => candidate === command);
        if (!name) throw new UsageError(`Unknown command ${command ?? "(none)"}.`);
        const tsconfig = required(values, "workspace");
        const refusal = refusalWithoutOptIn(tsconfig, values.experimental, "Add --experimental.");
        if (refusal) {
            report(refusal, values, output);
            return 1;
        }
        const request = requestFrom(name, tsconfig, values);
        const { result, workspace } = runRequest(request, undefined, { withCommitMessage: hasCommitMessage(values) });
        if (result.status === "success" && workspace && values.commit) {
            const { result: committed, exitCode } = applyAndCommit(workspace, result);
            report(committed, values, output, workspace);
            return exitCode;
        }
        // Written first, so that no result says `success` for changes that could not be written.
        if (result.status === "success" && values.apply && workspace) writeEdits(workspace, result.edits);
        report(result, values, output, workspace);
        return result.status === "success" ? 0 : 1;
    } catch (error) {
        if (error instanceof UsageError || isBadCommandLine(error))
            output.err(`${error.message}\nRun riktig-ts --help for the usage.\n`);
        else {
            output.err(`${error instanceof Error ? error.message : String(error)}\n`);
            if (!(error instanceof RequestError)) output.err(crashNotice(environment()));
        }
        return 2;
    }
}

/** Nothing is written when the change could not be committed by itself. */
function applyAndCommit(workspace: Workspace, result: SuccessResult): { result: Result; exitCode: number } {
    const files = [...new Set(result.edits.map(({ file }) => file))];
    const refusal = refusalBeforeApplying(workspace, files);
    if (refusal) return { result: refusal, exitCode: 1 };
    writeEdits(workspace, result.edits);
    const { subject, body, trailer } = result.commit;
    const failure = commitFiles(workspace.root, files, `${subject}\n\n${body}\n\n${trailer}\n`);
    if (failure === undefined) return { result, exitCode: 0 };
    const message = `The change is applied, but git did not commit it: ${failure}`;
    const warnings: Warning[] = [...result.warnings, { code: "commit-failed", message }];
    return { result: { ...result, warnings }, exitCode: 3 };
}

/** `--commit` commits with the message that `--commit-message` prints. */
function hasCommitMessage(values: Values) {
    return values["commit-message"] === true || values.commit === true;
}

function explainRefusalCommand(args: readonly string[], output: Output): number {
    const { values, positionals } = parseArgs({
        args: [...args],
        allowPositionals: true,
        options: { json: { type: "boolean", default: false } },
    });
    if (positionals.length !== 1) throw new UsageError("Give one code: riktig-ts explain-refusal CODE [--json]");
    const guidance = explainCode(positionals[0]);
    if (!guidance) {
        output.err(`${unknownCodeMessage(positionals[0])}\n`);
        return 2;
    }
    if (values.json) output.out(JSON.stringify(guidance, undefined, 2) + "\n");
    else output.out(formatGuidance(guidance));
    return 0;
}

/** What `parseArgs` throws for an unknown option, a missing value, or a stray argument. */
function isBadCommandLine(error: unknown): error is TypeError {
    return error instanceof TypeError && "code" in error && String(error.code).startsWith("ERR_PARSE_ARGS_");
}

function report(result: Result, values: Values, output: Output, workspace?: Workspace) {
    const withCommitMessage = hasCommitMessage(values);
    if (values.json === true) {
        let printed: object = result;
        // JSON leaves out a property that is undefined.
        if (!withCommitMessage) printed = { ...result, commit: undefined };
        output.out(JSON.stringify(printed, undefined, 2) + "\n");
        return;
    }
    if (result.status === "refused") {
        for (const reason of result.reasons) {
            const where = reason.location
                ? `${reason.location.file}:${reason.location.start.line}:${reason.location.start.column}: `
                : "";
            output.err(`${where}refused (${reason.code}): ${reason.message}\n`);
            if (reason.suggestion) output.err(`  ${reason.suggestion}\n`);
        }
        return;
    }
    if (!workspace) throw new Error("A result with edits needs the workspace that they are for.");
    const textEdits = toTextEdits(workspace, result.edits);
    for (const fileName of new Set(textEdits.map((edit) => edit.fileName))) {
        const fileEdits = textEdits.filter((edit) => edit.fileName === fileName);
        output.out(unifiedDiff(workspace.relativePath(fileName), workspace.textOf(fileName)!, fileEdits));
    }
    if (withCommitMessage) {
        const { subject, body, trailer } = result.commit;
        output.out(`${subject}\n\n${body}\n\n${trailer}\n`);
    }
    for (const warning of result.warnings) output.err(`warning (${warning.code}): ${warning.message}\n`);
}

if (require.main === module) {
    const argv = process.argv.slice(2);
    let tellAboutNewerVersion = () => {};
    if (argv[0] === "mcp" && argv.length === 1) {
        // Loaded only here, so that the other commands start without the SDK.
        void import("./mcp.js").then((mcp) => {
            mcp.serveMcp(currentToolEnvironment);
        });
    } else if (argv[0] === "doctor") {
        // doctor waits for the registry itself, so the launcher's notice would only repeat it.
        const output = {
            out: (text: string) => process.stdout.write(text),
            err: (text: string) => process.stderr.write(text),
        };
        void doctorCommand(
            argv.slice(1),
            output,
            currentDoctorContext(currentToolEnvironment(), refactoringNames),
        ).then((exitCode) => {
            process.exitCode = exitCode;
        });
    } else {
        if (argv[0] !== "skill")
            tellAboutNewerVersion = startCheckingForNewerVersion("riktig-ts", currentToolEnvironment().version);
        process.exitCode = main(argv, {
            out: (text) => process.stdout.write(text),
            err: (text) => process.stderr.write(text),
        });
        tellAboutNewerVersion();
    }
}
