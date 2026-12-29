import * as path from "node:path";
import { commitTrailer } from "./commitMessage.js";
import { refuseAsExperimental } from "./experimental.js";
import type { RefusedResult, Result } from "./protocol.js";
import { refactoringNamed, type OptionSpecification, type Refactoring } from "./refactorings.js";
import { resolveLocation, type RequestedLocation } from "./selectionPattern.js";
import { RequestError, Workspace } from "./workspace.js";

/** A request of the shared protocol. `workspace` is the tsconfig.json. */
export interface Request {
    refactoring: string;
    workspace: string;
    location: RequestedLocation;
    options?: Record<string, unknown>;
}

export interface Outcome {
    result: Result;
    /** What was loaded to get the result; absent when the request was refused before that. */
    workspace?: Workspace;
}

/** The experimental gate comes before anything looks at the workspace. */
export function refusalWithoutOptIn(
    tsconfig: string,
    experimental: unknown,
    howToOptIn: string,
): RefusedResult | undefined {
    if (experimental === true) return undefined;
    return refuseAsExperimental(path.dirname(path.resolve(tsconfig)), howToOptIn);
}

/** The one way the command line and the MCP server run a refactoring. */
export function runRequest(
    request: Request,
    howToOptIn = "Set `experimental: true` in `options`.",
    { withCommitMessage = true } = {},
): Outcome {
    const refactoring = refactoringNamed(request.refactoring);
    if (!refactoring) throw new RequestError(`There is no refactoring ${request.refactoring}.`);
    const options = request.options ?? {};
    const refusal = refusalWithoutOptIn(request.workspace, options.experimental, howToOptIn);
    if (refusal) return { result: refusal };
    checkOptions(refactoring, options);

    const workspace = Workspace.fromTsconfig(request.workspace);
    const place = resolveLocation(workspace, request.location, refactoring.location);
    if ("status" in place) return { result: place, workspace };
    const values = { ...options };
    let resolvedAnOption = false;
    for (const { name, type } of refactoring.options) {
        // A further location may also be given by the older form, a name.
        if (type !== "location" || typeof values[name] !== "object") continue;
        const further = values[name] as Partial<RequestedLocation>;
        const resolved = resolveLocation(workspace, { ...further, file: further.file ?? place.file }, "cursor");
        if ("status" in resolved) return { result: resolved, workspace };
        values[name] = resolved;
        resolvedAnOption = true;
    }
    if (!withCommitMessage) values.commitMessage = false;
    const result = refactoring.run(workspace, place, values);
    if (resolvedAnOption && result.status === "success") {
        // The trailer has the options as the request gave them.
        const asRequested = { ...options, file: place.file, position: place.start };
        result.commit.trailer = commitTrailer(workspace, request.refactoring, asRequested);
    }
    return { result, workspace };
}

function checkOptions(refactoring: Refactoring, options: Record<string, unknown>) {
    for (const name of Object.keys(options)) {
        if (name !== "experimental" && !refactoring.options.some((option) => option.name === name))
            throw new RequestError(`There is no option \`${name}\`.`);
    }
    for (const option of refactoring.options) {
        const value = options[option.name];
        if (value === undefined) {
            if (option.required) throw new RequestError(`The option \`${option.name}\` is required.`);
        } else if (!hasTheType(option, value)) {
            throw new RequestError(`The option \`${option.name}\` has a value of the wrong kind.`);
        }
    }
}

function hasTheType({ type, values }: OptionSpecification, value: unknown): boolean {
    switch (type) {
        case "boolean":
            return typeof value === "boolean";
        case "text":
            return typeof value === "string";
        case "string":
            return typeof value === "string" && value !== "" && (values?.includes(value) ?? true);
        case "string-list":
            return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string");
        case "location":
            return (typeof value === "string" && value !== "") || (typeof value === "object" && value !== null);
    }
}
