import { refusals, type warnings } from "./codes.js";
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
    code: WarningCode;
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

export type RefusalCode = keyof typeof refusals;
export type WarningCode = keyof typeof warnings;

/** The stable refusal codes; codes.ts explains each one. */
export const RefusalCodes = Object.keys(refusals) as RefusalCode[];
