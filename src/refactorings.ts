import type { Position, Result } from "./protocol.js";
import * as library from "./library.js";
import type { Workspace } from "./workspace.js";

/** An option of a refactoring, under the name it has in a request. */
export interface OptionSpecification {
    name: string;
    /** A "text" can be empty and have several lines; the command line reads it from stdin for `-`. */
    type: "string" | "text" | "boolean" | "string-list" | "location";
    required?: boolean;
    /** For a string that takes only these values. */
    values?: readonly string[];
    description: string;
}

/** Where the refactoring acts, after selection patterns are checked and followed. */
export interface Place {
    file: string;
    start: Position;
    end: Position;
}

export interface Refactoring {
    location: "cursor" | "range";
    options: readonly OptionSpecification[];
    /** The options have been checked against `options`; `experimental` is passed on to the library's gate. */
    run(workspace: Workspace, place: Place, options: Record<string, unknown>): Result;
}

/** A library function; each takes its own request, which `options` has been checked to fit. */
type LibraryFunction = (workspace: Workspace, request: never) => Result;

function atCursor(refactoring: LibraryFunction, options: readonly OptionSpecification[] = []): Refactoring {
    return {
        location: "cursor",
        options,
        run: (workspace, { file, start }, values) =>
            refactoring(workspace, { ...values, file, position: start } as never),
    };
}

function onRange(refactoring: LibraryFunction, options: readonly OptionSpecification[] = []): Refactoring {
    return {
        location: "range",
        options,
        run: (workspace, place, values) => refactoring(workspace, { ...values, ...place } as never),
    };
}

const newName = (what: string): OptionSpecification => ({
    name: "newName",
    type: "string",
    required: true,
    description: `The name of ${what}.`,
});

/** Every refactoring except Rename takes it. */
const allowCallerInfoChanges: OptionSpecification = {
    name: "allowCallerInfoChanges",
    type: "boolean",
    description:
        "Accept that moved code which reads `__filename`, `__dirname`, or `import.meta` sees another file. This can change behavior, so ask the user first.",
};

const target = (description: string): OptionSpecification => ({
    name: "target",
    type: "string",
    required: true,
    description,
});

export const refactorings = {
    rename: atCursor(library.rename, [
        newName("the symbol"),
        {
            name: "allowDynamicAccess",
            type: "boolean",
            description:
                "Rename although code may use the old or new name by its spelling at run time, with a warning at each such use. This can change behavior, so ask the user first.",
        },
    ]),
    "extract-iife": onRange(library.extractIife, [allowCallerInfoChanges]),
    "extract-method": onRange(library.extractMethod, [newName("the new function"), allowCallerInfoChanges]),
    "make-method-static": atCursor(library.makeMethodStatic, [
        { name: "receiverName", type: "string", description: "The name of the new receiver parameter." },
        {
            name: "pass",
            type: "string",
            values: ["receiver", "members"],
            description: 'What the method is passed. Only "receiver", the default, is supported.',
        },
        allowCallerInfoChanges,
    ]),
    "move-static-member": atCursor(library.moveStaticMember, [
        target("The class to move to, as `path/to/file.ts#ClassName`, relative to the workspace root."),
        allowCallerInfoChanges,
    ]),
    "extract-variable": onRange(library.extractVariable, [newName("the new variable"), allowCallerInfoChanges]),
    "extract-constant": onRange(library.extractConstant, [newName("the new constant"), allowCallerInfoChanges]),
    "inline-variable": atCursor(library.inlineVariable, [allowCallerInfoChanges]),
    "remove-unused-import": atCursor(library.removeUnusedImport, [allowCallerInfoChanges]),
    "introduce-guard-clause": atCursor(library.introduceGuardClause, [allowCallerInfoChanges]),
    "move-to-module-level": atCursor(library.moveToModuleLevel, [allowCallerInfoChanges]),
    "remove-dead-assignment": atCursor(library.removeDeadAssignment, [allowCallerInfoChanges]),
    "replace-parameter-with-value": atCursor(library.replaceParameterWithValue, [allowCallerInfoChanges]),
    "return-from-each-branch": atCursor(library.returnFromEachBranch, [allowCallerInfoChanges]),
    "unroll-loop": atCursor(library.unrollLoop, [allowCallerInfoChanges]),
    "convert-to-instance-method": atCursor(library.convertToInstanceMethod, [
        {
            name: "receiver",
            type: "string",
            required: true,
            description: "The name of the first parameter, which becomes the receiver.",
        },
        allowCallerInfoChanges,
    ]),
    "move-to-module": atCursor(library.moveToModule, [
        target("The file to move the function to, relative to the workspace root."),
        allowCallerInfoChanges,
    ]),
    "inline-function": atCursor(library.inlineFunction, [allowCallerInfoChanges]),
    "extract-object-from-arguments": atCursor(library.extractObjectFromArguments, [
        {
            name: "parameters",
            type: "string-list",
            required: true,
            description: "The names of the parameters to group; they must be next to each other.",
        },
        { name: "typeName", type: "string", required: true, description: "The name of the new type." },
        allowCallerInfoChanges,
    ]),
    "replace-duplicate-method": atCursor(library.replaceDuplicateFunction, [
        {
            name: "keep",
            type: "location",
            required: true,
            description: "The function to keep, declared next to the duplicate: its name, or a use of it.",
        },
        allowCallerInfoChanges,
    ]),
    "change-comment": onRange(library.changeComment, [
        {
            name: "newText",
            type: "text",
            required: true,
            description: "The new comment with its delimiters, such as `// Sorted by date.`, on one line or several.",
        },
        allowCallerInfoChanges,
    ]),
    "remove-comment": onRange(library.removeComment, [allowCallerInfoChanges]),
} satisfies Record<string, Refactoring>;

export type RefactoringName = keyof typeof refactorings;

export const refactoringNames = Object.keys(refactorings) as RefactoringName[];

export function refactoringNamed(name: string): Refactoring | undefined {
    if (!Object.hasOwn(refactorings, name)) return undefined;
    return refactorings[name as RefactoringName];
}
