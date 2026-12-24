import type { RefusedResult, Result } from "./protocol.js";
import type { Workspace } from "./workspace.js";

/** Every refactoring is experimental, so each request must opt in. */
export interface ExperimentalRequest {
    experimental?: boolean;
    /** Every refactoring except Rename takes it; only a move to another file can need it. */
    allowCallerInfoChanges?: boolean;
    /**
     * `false` when nothing will read the result's `commit`. It then isn't checked for reliance on the
     * `allow…` options, which means running the refactoring again, so it must not be used.
     */
    commitMessage?: boolean;
}

export function refuseAsExperimental(workspaceRoot: string, howToOptIn: string): RefusedResult {
    return {
        status: "refused",
        workspaceRoot,
        reasons: [
            {
                code: "experimental-refactoring",
                message: "This refactoring is experimental: it might change behavior in cases nobody has found yet.",
                suggestion: howToOptIn,
            },
        ],
    };
}

/** The refactoring as the library offers it: it runs only when the request opts in. */
export function requiringOptIn<Request extends object, Options extends unknown[]>(
    refactoring: (workspace: Workspace, request: Request, ...options: Options) => Result,
) {
    return (workspace: Workspace, request: Request & ExperimentalRequest, ...options: Options): Result => {
        if (request.experimental !== true)
            return refuseAsExperimental(workspace.root, "Set `experimental: true` in the request.");
        return refactoring(workspace, request, ...options);
    };
}
