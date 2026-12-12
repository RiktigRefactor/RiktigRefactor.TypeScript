#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { unifiedDiff } from "./diff.js";
import { applyProtocolEdits, toTextEdits } from "./edits.js";
import { extractConstant } from "./extractConstant.js";
import { extractIife } from "./extractIife.js";
import { extractMethod } from "./extractMethod.js";
import { extractVariable } from "./extractVariable.js";
import { installInstructionsFrom } from "./installInstructions.js";
import { inlineVariable } from "./inlineVariable.js";
import { removeUnusedImport } from "./removeUnusedImport.js";
import { introduceGuardClause } from "./introduceGuardClause.js";
import { moveToModule } from "./moveToModule.js";
import { moveToModuleLevel } from "./moveToModuleLevel.js";
import { removeDeadAssignment } from "./removeDeadAssignment.js";
import { replaceParameterWithValue } from "./replaceParameterWithValue.js";
import { returnFromEachBranch } from "./returnFromEachBranch.js";
import { unrollLoop } from "./unrollLoop.js";
import { extractObjectFromArguments } from "./extractObjectFromArguments.js";
import { convertToInstanceMethod } from "./convertToInstanceMethod.js";
import { inlineFunction } from "./inlineFunction.js";
import { replaceDuplicateFunction } from "./replaceDuplicateFunction.js";
import { makeMethodStatic } from "./makeMethodStatic.js";
import { moveStaticMember } from "./moveStaticMember.js";
import type { Position, Result } from "./protocol.js";
import { rename } from "./rename.js";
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

  riktig-ts doctor [--workspace tsconfig.json] [--json]
      Checks whether the tool can refactor in a workspace. It changes nothing.

  riktig-ts rename --workspace tsconfig.json --file src/foo.ts --at 12:5 --new-name count [--apply] [--json]
  riktig-ts extract-iife --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 [--apply] [--json]
  riktig-ts extract-method --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name computeTotal [--apply] [--json]
  riktig-ts make-method-static --workspace tsconfig.json --file src/foo.ts --at 12:5 [--receiver-name order] [--apply] [--json]
  riktig-ts move-static-member --workspace tsconfig.json --file src/foo.ts --at 12:5 --target src/pricing.ts#Pricing [--apply] [--json]

  riktig-ts extract-variable --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --new-name subtotal [--apply] [--json]
  riktig-ts extract-constant --workspace tsconfig.json --file src/foo.ts --from 12:19 --to 12:30 --name TAX_RATE [--apply] [--json]
  riktig-ts inline-variable --workspace tsconfig.json --file src/foo.ts --at 12:11 [--apply] [--json]
  riktig-ts remove-unused-import --workspace tsconfig.json --file src/foo.ts --at 1:10 [--apply] [--json]
  riktig-ts introduce-guard-clause --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts move-to-module-level --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts remove-dead-assignment --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts replace-parameter-with-value --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts return-from-each-branch --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts unroll-loop --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts convert-to-instance-method --workspace tsconfig.json --file src/foo.ts --at 12:10 --receiver order [--apply] [--json]
  riktig-ts move-to-module --workspace tsconfig.json --file src/foo.ts --at 12:10 --target src/pricing.ts [--apply] [--json]
  riktig-ts inline-function --workspace tsconfig.json --file src/foo.ts --at 12:5 [--apply] [--json]
  riktig-ts extract-object-from-arguments --workspace tsconfig.json --file src/foo.ts --at 12:10 --parameters price,qty --type-name QuoteLine [--apply] [--json]
  riktig-ts replace-duplicate-method --workspace tsconfig.json --file src/foo.ts --at 12:10 --keep total [--apply] [--json]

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
    name?: string;
    parameters?: string;
    "type-name"?: string;
    keep?: string;
    receiver?: string;
    "receiver-name"?: string;
    target?: string;
}

const commands: Record<string, (workspace: Workspace, file: string, values: OptionValues) => Result> = {
    rename: (workspace, file, values) =>
        rename(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            newName: required(values["new-name"], "new-name"),
        }),
    "extract-iife": (workspace, file, values) =>
        extractIife(workspace, {
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
        }),
    "extract-method": (workspace, file, values) =>
        extractMethod(workspace, {
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
            newName: required(values["new-name"], "new-name"),
        }),
    "extract-variable": (workspace, file, values) =>
        extractVariable(workspace, {
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
            newName: required(values["new-name"], "new-name"),
        }),
    "extract-constant": (workspace, file, values) =>
        extractConstant(workspace, {
            file,
            start: parsePosition(values.from, "from"),
            end: parsePosition(values.to, "to"),
            name: required(values.name, "name"),
        }),
    "inline-variable": (workspace, file, values) =>
        inlineVariable(workspace, { file, position: parsePosition(values.at, "at") }),
    "remove-unused-import": (workspace, file, values) =>
        removeUnusedImport(workspace, { file, position: parsePosition(values.at, "at") }),
    "introduce-guard-clause": (workspace, file, values) =>
        introduceGuardClause(workspace, { file, position: parsePosition(values.at, "at") }),
    "move-to-module-level": (workspace, file, values) =>
        moveToModuleLevel(workspace, { file, position: parsePosition(values.at, "at") }),
    "remove-dead-assignment": (workspace, file, values) =>
        removeDeadAssignment(workspace, { file, position: parsePosition(values.at, "at") }),
    "replace-parameter-with-value": (workspace, file, values) =>
        replaceParameterWithValue(workspace, { file, position: parsePosition(values.at, "at") }),
    "return-from-each-branch": (workspace, file, values) =>
        returnFromEachBranch(workspace, { file, position: parsePosition(values.at, "at") }),
    "unroll-loop": (workspace, file, values) =>
        unrollLoop(workspace, { file, position: parsePosition(values.at, "at") }),
    "convert-to-instance-method": (workspace, file, values) =>
        convertToInstanceMethod(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            receiver: required(values.receiver, "receiver"),
        }),
    "move-to-module": (workspace, file, values) =>
        moveToModule(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            target: required(values.target, "target"),
        }),
    "inline-function": (workspace, file, values) =>
        inlineFunction(workspace, { file, position: parsePosition(values.at, "at") }),
    "extract-object-from-arguments": (workspace, file, values) =>
        extractObjectFromArguments(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            parameters: required(values.parameters, "parameters").split(","),
            typeName: required(values["type-name"], "type-name"),
        }),
    "replace-duplicate-method": (workspace, file, values) =>
        replaceDuplicateFunction(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            keep: required(values.keep, "keep"),
        }),
    "make-method-static": (workspace, file, values) =>
        makeMethodStatic(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            receiverName: values["receiver-name"],
        }),
    "move-static-member": (workspace, file, values) =>
        moveStaticMember(workspace, {
            file,
            position: parsePosition(values.at, "at"),
            target: required(values.target, "target"),
        }),
};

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
        const { values } = parseArgs({
            args: rest,
            options: {
                workspace: { type: "string" },
                file: { type: "string" },
                at: { type: "string" },
                from: { type: "string" },
                to: { type: "string" },
                "new-name": { type: "string" },
                name: { type: "string" },
                parameters: { type: "string" },
                "type-name": { type: "string" },
                keep: { type: "string" },
                receiver: { type: "string" },
                "receiver-name": { type: "string" },
                target: { type: "string" },
                apply: { type: "boolean", default: false },
                json: { type: "boolean", default: false },
            },
        });
        const run = commands[command ?? ""];
        if (!run) throw new UsageError(`Unknown command ${command ?? "(none)"}.`);
        const workspace = Workspace.fromTsconfig(required(values.workspace, "workspace"));
        const file = required(values.file, "file");
        const result = run(workspace, file, values);
        report(workspace, result, values.json, output);
        if (result.status !== "success") return 1;
        if (values.apply) {
            for (const [fileName, text] of applyProtocolEdits(workspace, result.edits))
                fs.writeFileSync(fileName, text);
        }
        return 0;
    } catch (error) {
        if (error instanceof UsageError) output.err(`${error.message}\n\n${usage}\n`);
        else {
            output.err(`${error instanceof Error ? error.message : String(error)}\n`);
            if (!(error instanceof RequestError)) output.err(crashNotice(environment()));
        }
        return 2;
    }
}

function report(workspace: Workspace, result: Result, asJson: boolean, output: Output) {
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
