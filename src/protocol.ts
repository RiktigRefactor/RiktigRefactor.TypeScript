/** A 1-based position; the column counts Unicode scalar values. */
export interface Position {
    line: number;
    column: number;
}

export interface Location {
    file: string;
    start: Position;
    end: Position;
}

export interface Edit extends Location {
    newText: string;
}

export interface Warning {
    code: string;
    message: string;
    location?: Location;
}

export interface Reason {
    code: RefusalCode;
    message: string;
    location?: Location;
    suggestion?: string;
}

export interface CommitMessage {
    subject: string;
    body: string;
    trailer: string;
}

export interface SuccessResult {
    status: "success";
    workspaceRoot: string;
    edits: Edit[];
    warnings: Warning[];
    commit: CommitMessage;
}

export interface RefusedResult {
    status: "refused";
    workspaceRoot: string;
    reasons: Reason[];
}

export type Result = SuccessResult | RefusedResult;

/** The stable refusal codes; refusal-codes.md documents each one. */
export const RefusalCodes = [
    "no-symbol",
    "not-renameable",
    "invalid-identifier",
    "would-introduce-errors",
    "conflicting-declaration",
    "binding-would-change",
    "dynamic-access-possible",
    "runtime-protocol-name",
    "string-names-symbol",
    "structurally-related-type",
    "invalid-selection",
    "non-local-control-flow",
    "contains-await",
    "arguments-or-super",
    "direct-eval",
    "selection-is-reference",
    "expression-writes-variable",
    "captured-variable",
    "possible-temporal-dead-zone",
    "writes-lost-on-exception",
    "declaration-escapes",
    "hoisted-declaration",
    "type-not-nameable",
    "type-would-change",
    "option-not-supported",
    "not-an-instance-method",
    "dynamic-dispatch",
    "generic-class",
    "receiver-may-be-null",
    "class-name-not-in-scope",
    "method-used-as-value",
    "super-in-body",
    "this-type",
    "arguments-in-body",
    "not-movable",
    "target-not-found",
    "initialization-order",
    "target-not-in-scope",
    "reference-not-through-class",
    "import-would-be-removed",
    "initializer-has-effects",
    "this-in-static-member",
    "not-evaluated-once",
    "evaluation-order",
    "not-a-literal",
    "literal-position",
    "not-a-module",
    "not-inlinable",
    "initializer-not-stable",
    "comment-would-be-lost",
    "binding-is-used",
    "not-an-import",
    "import-has-side-effects",
    "not-a-dead-assignment",
    "value-has-effects",
    "not-a-branch-assignment",
    "variable-may-be-observed",
    "no-guard-form",
    "not-an-unrollable-loop",
    "iteration-may-be-patched",
    "not-a-parameter",
    "argument-not-same-literal",
    "not-a-nested-function",
    "captures-variable",
    "not-a-function",
    "depends-on-module",
    "import-would-change-load-order",
    "not-convertible",
    "not-a-duplicate",
    "not-in-function-body",
    "enclosing-function-not-supported",
    "needs-enclosing-scope",
    "class-not-supported",
    "this-may-be-uninitialized",
    "file-not-type-checked",
    "experimental-refactoring",
    "caller-info-would-change",
    "internal-verification-failed",
] as const;

export type RefusalCode = (typeof RefusalCodes)[number];
