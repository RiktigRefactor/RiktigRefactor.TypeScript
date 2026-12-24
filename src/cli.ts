#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { unifiedDiff } from "./diff.js";
import { explainCode, formatGuidance, unknownCodeMessage } from "./explain.js";
import { refuseAsExperimental } from "./experimental.js";
import {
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
    removeDeadAssignment,
    removeUnusedImport,
    rename,
    replaceDuplicateFunction,
    replaceParameterWithValue,
    returnFromEachBranch,
    unrollLoop,
    type KeepLocation,
} from "./index.js";
import { applyProtocolEdits, toTextEdits } from "./edits.js";
import { installInstructionsFrom } from "./installInstructions.js";
import type { Position, Result } from "./protocol.js";
import { currentDoctorContext, doctorCommand } from "./doctor.js";
import { startCheckingForNewerVersion } from "./newerVersion.js";
import { crashNotice, currentToolEnvironment, issueDraft, type ToolEnvironment } from "./reportIssue.js";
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

  riktig-ts explain-refusal CODE [--json]
      Says what a refusal or warning code means, and what to do about it.

  riktig-ts doctor [--workspace tsconfig.json] [--json]
      Checks whether the tool can refactor in a workspace. It changes nothing.

  riktig-ts rename --workspace tsconfig.json --file src/foo.ts --at 12:5 --new-name count [--allow-dynamic-access] --experimental [--apply] [--json]
  riktig-ts extract-iife --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --experimental [--apply] [--json]
  riktig-ts extract-method --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name computeTotal --experimental [--apply] [--json]
  riktig-ts make-method-static --workspace tsconfig.json --file src/foo.ts --at 12:5 [--receiver-name order] --experimental [--apply] [--json]
  riktig-ts move-static-member --workspace tsconfig.json --file src/foo.ts --at 12:5 --target src/pricing.ts#Pricing [--allow-caller-info-changes] --experimental [--apply] [--json]

  riktig-ts extract-variable --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name subtotal --experimental [--apply] [--json]
  riktig-ts extract-constant --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name TAX_RATE --experimental [--apply] [--json]
  riktig-ts inline-variable --workspace tsconfig.json --file src/foo.ts --at 12:11 --experimental [--apply] [--json]
  riktig-ts remove-unused-import --workspace tsconfig.json --file src/foo.ts --at 1:10 --experimental [--apply] [--json]
  riktig-ts introduce-guard-clause --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts move-to-module-level --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts remove-dead-assignment --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts replace-parameter-with-value --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts return-from-each-branch --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts unroll-loop --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts convert-to-instance-method --workspace tsconfig.json --file src/foo.ts --at 12:10 --receiver order --experimental [--apply] [--json]
  riktig-ts move-to-module --workspace tsconfig.json --file src/foo.ts --at 12:10 --target src/pricing.ts [--allow-caller-info-changes] --experimental [--apply] [--json]
  riktig-ts inline-function --workspace tsconfig.json --file src/foo.ts --at 12:5 --experimental [--apply] [--json]
  riktig-ts extract-object-from-arguments --workspace tsconfig.json --file src/foo.ts --at 12:10 --parameters price,qty --type-name QuoteLine --experimental [--apply] [--json]
  riktig-ts replace-duplicate-method --workspace tsconfig.json --file src/foo.ts --at 12:10 --keep-at 3:10 [--keep-file src/foo.ts] --experimental [--apply] [--json]

Every refactoring is experimental, so each one also needs --experimental.
Positions are line:column, 1-based; columns count Unicode scalar values.
--to is the position just after the selection.
Without --apply, prints a unified diff. With --json, prints the protocol result instead.
Exit codes: 0 success, 1 refused, 2 error.

AI agents: run \`riktig-ts skill\` before using this tool.`;

class UsageError extends Error {}

interface OptionValues {
    at?: string;
    from?: string;
    to?: string;
    "new-name"?: string;
    parameters?: string;
    "type-name"?: string;
    keep?: string;
    "keep-at"?: string;
    "keep-file"?: string;
    "allow-dynamic-access"?: boolean;
    "allow-caller-info-changes"?: boolean;
    receiver?: string;
    "receiver-name"?: string;
    target?: string;
}

const commands: Record<string, (workspace: Workspace, file: string, values: OptionValues) => Result> = {
    rename: (workspace, file, values) =>
        rename(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            newName: required(values["new-name"], "new-name"),
            allowDynamicAccess: values["allow-dynamic-access"],
        }),
    "extract-iife": (workspace, file, values) =>
        extractIife(workspace, {
            experimental: true,
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
        }),
    "extract-method": (workspace, file, values) =>
        extractMethod(workspace, {
            experimental: true,
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
            newName: required(values["new-name"], "new-name"),
        }),
    "extract-variable": (workspace, file, values) =>
        extractVariable(workspace, {
            experimental: true,
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
            newName: required(values["new-name"], "new-name"),
        }),
    "extract-constant": (workspace, file, values) =>
        extractConstant(workspace, {
            experimental: true,
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
            newName: required(values["new-name"], "new-name"),
        }),
    "inline-variable": (workspace, file, values) =>
        inlineVariable(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "remove-unused-import": (workspace, file, values) =>
        removeUnusedImport(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "introduce-guard-clause": (workspace, file, values) =>
        introduceGuardClause(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "move-to-module-level": (workspace, file, values) =>
        moveToModuleLevel(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "remove-dead-assignment": (workspace, file, values) =>
        removeDeadAssignment(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "replace-parameter-with-value": (workspace, file, values) =>
        replaceParameterWithValue(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "return-from-each-branch": (workspace, file, values) =>
        returnFromEachBranch(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "unroll-loop": (workspace, file, values) =>
        unrollLoop(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "convert-to-instance-method": (workspace, file, values) =>
        convertToInstanceMethod(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            receiver: required(values.receiver, "receiver"),
        }),
    "move-to-module": (workspace, file, values) =>
        moveToModule(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            target: required(values.target, "target"),
            allowCallerInfoChanges: values["allow-caller-info-changes"],
        }),
    "inline-function": (workspace, file, values) =>
        inlineFunction(workspace, { experimental: true, file, position: parsePosition(values.at, "at") }),
    "extract-object-from-arguments": (workspace, file, values) =>
        extractObjectFromArguments(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            parameters: required(values.parameters, "parameters").split(","),
            typeName: required(values["type-name"], "type-name"),
        }),
    "replace-duplicate-method": (workspace, file, values) =>
        replaceDuplicateFunction(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            keep: keepOption(values),
        }),
    "make-method-static": (workspace, file, values) =>
        makeMethodStatic(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            receiverName: values["receiver-name"],
        }),
    "move-static-member": (workspace, file, values) =>
        moveStaticMember(workspace, {
            experimental: true,
            file,
            position: parsePosition(values.at, "at"),
            target: required(values.target, "target"),
            allowCallerInfoChanges: values["allow-caller-info-changes"],
        }),
};

/** `--keep-at` with `--keep-file`, or the older `--keep NAME`. */
function keepOption(values: OptionValues): KeepLocation | string {
    if (values.keep && !values["keep-at"] && !values["keep-file"]) return values.keep;
    if (values.keep) throw new UsageError("Give the function to keep with --keep-at or with --keep, not both.");
    return { file: values["keep-file"], start: parsePosition(values["keep-at"], "keep-at") };
}

function parsePosition(text: string | undefined, option: string): Position {
    const match = /^(\d+):(\d+)$/.exec(text ?? "");
    if (!match) throw new UsageError(`--${option} needs a position written as line:column.`);
    return { line: Number(match[1]), column: Number(match[2]) };
}

function required(value: string | undefined, option: string): string {
    if (!value) throw new UsageError(`--${option} is required.`);
    return value;
}

export const refactoringNames = Object.keys(commands);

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
        const { values } = parseArgs({
            args: rest,
            options: {
                workspace: { type: "string" },
                file: { type: "string" },
                at: { type: "string" },
                from: { type: "string" },
                to: { type: "string" },
                "new-name": { type: "string" },
                parameters: { type: "string" },
                "type-name": { type: "string" },
                keep: { type: "string" },
                "keep-at": { type: "string" },
                "keep-file": { type: "string" },
                "allow-dynamic-access": { type: "boolean" },
                "allow-caller-info-changes": { type: "boolean" },
                receiver: { type: "string" },
                "receiver-name": { type: "string" },
                target: { type: "string" },
                apply: { type: "boolean", default: false },
                json: { type: "boolean", default: false },
                experimental: { type: "boolean", default: false },
            },
        });
        const run = commands[command ?? ""];
        if (!run) throw new UsageError(`Unknown command ${command ?? "(none)"}.`);
        const tsconfig = required(values.workspace, "workspace");
        if (!values.experimental) {
            const root = path.dirname(path.resolve(tsconfig));
            report(refuseAsExperimental(root, "Add --experimental."), values.json, output);
            return 1;
        }
        const workspace = Workspace.fromTsconfig(tsconfig);
        const file = required(values.file, "file");
        const result = run(workspace, file, values);
        report(result, values.json, output, workspace);
        if (result.status !== "success") return 1;
        if (values.apply) {
            for (const [fileName, text] of applyProtocolEdits(workspace, result.edits))
                fs.writeFileSync(fileName, text);
        }
        return 0;
    } catch (error) {
        if (error instanceof UsageError || isBadCommandLine(error)) output.err(`${error.message}\n\n${usage}\n`);
        else {
            output.err(`${error instanceof Error ? error.message : String(error)}\n`);
            if (!(error instanceof RequestError)) output.err(crashNotice(environment()));
        }
        return 2;
    }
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

function report(result: Result, asJson: boolean, output: Output, workspace?: Workspace) {
    if (asJson) {
        output.out(JSON.stringify(result, undefined, 2) + "\n");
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
        output.out(unifiedDiff(workspace.relativePath(fileName), workspace.files.get(fileName)!, fileEdits));
    }
    for (const warning of result.warnings) output.err(`warning (${warning.code}): ${warning.message}\n`);
}

if (require.main === module) {
    const argv = process.argv.slice(2);
    let tellAboutNewerVersion = () => {};
    if (argv[0] === "doctor") {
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
