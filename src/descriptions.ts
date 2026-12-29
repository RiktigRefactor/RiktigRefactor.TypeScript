import type { RefusalCode } from "./protocol.js";
import type { RefactoringName } from "./refactorings.js";

/** What an agent needs to choose and call a refactoring; the MCP tool descriptions are made of these. */
export interface Description {
    summary: string;
    useWhen: string;
    /** What the location must cover. */
    location: string;
    preconditions: string;
    commonRefusals: RefusalCode[];
}

export const descriptions: Record<RefactoringName, Description> = {
    rename: {
        summary: "Renames a symbol and every reference to it across the workspace.",
        useWhen: "a name is wrong, vague, or no longer fits. A search and replace would change other things too.",
        location: "A cursor on a declaration or a use of the symbol.",
        preconditions:
            "Every declaration and use is in the workspace, the new name collides with nothing, and no code reaches the name by its spelling.",
        commonRefusals: ["conflicting-declaration", "dynamic-access-possible", "not-renameable"],
    },
    "extract-iife": {
        summary:
            "Wraps an expression or whole statements in an immediately-invoked arrow function that captures nothing.",
        useWhen:
            "you want to see what a block of a long function reads and writes before deciding where it belongs. Use extract_method if you have a name for it.",
        location: "A range: one expression, or whole statements of one block.",
        preconditions: "No `await`, and no jump out of the selection; variables can cross as parameters and results.",
        commonRefusals: ["invalid-selection", "non-local-control-flow", "captured-variable"],
    },
    "extract-method": {
        summary: "Moves an expression or whole statements into a new function, and calls it.",
        useWhen: "a part of a function does one thing that you can name, or you want to test or reuse it.",
        location: "A range: one expression, or whole statements of one block, inside a function.",
        preconditions:
            "No `await`, and no jump out of the selection; the new name is unused; the types can be written out.",
        commonRefusals: ["invalid-selection", "captured-variable", "type-not-nameable"],
    },
    "make-method-static": {
        summary: "Turns an instance method into a static method that takes the object as its first parameter.",
        useWhen: "a method uses little of its object, is hard to test, or is to move to another class.",
        location: "A cursor on the method's name.",
        preconditions:
            "No override or same-named member in related types, and every use is a plain call on a proven instance.",
        commonRefusals: ["dynamic-dispatch", "receiver-may-be-null", "method-used-as-value"],
    },
    "move-static-member": {
        summary: "Moves a static method or field to another class, and rewrites every reference.",
        useWhen: "a member is used more by another class than by its own.",
        location: "A cursor on the member's name.",
        preconditions:
            "The member does not use `this`, a field has a literal value, and no reference runs while modules are being loaded.",
        commonRefusals: ["reference-not-through-class", "initialization-order", "this-in-static-member"],
    },
    "extract-variable": {
        summary: "Assigns an expression to a new local just before its statement and uses the local in its place.",
        useWhen: "an expression takes thought to read, or deserves a name.",
        location: "A range: the expression.",
        preconditions: "The expression is evaluated exactly once, and can be evaluated first.",
        commonRefusals: ["not-evaluated-once", "evaluation-order", "type-would-change"],
    },
    "extract-constant": {
        summary: "Moves a literal to a new module-level constant.",
        useWhen: "a literal has a meaning that its value does not tell.",
        location: "A range: one literal.",
        preconditions: "The file is a module, and a name means the same as the literal where it stands.",
        commonRefusals: ["not-a-literal", "literal-position", "not-a-module"],
    },
    "inline-variable": {
        summary: "Replaces the uses of a variable that is assigned once with its value.",
        useWhen: "a variable says no more than the expression it holds.",
        location: "A cursor on the variable's name.",
        preconditions: "A `const` whose value can be evaluated at each use without any difference.",
        commonRefusals: ["not-inlinable", "initializer-not-stable", "evaluation-order"],
    },
    "remove-unused-import": {
        summary: "Deletes an import that nothing uses.",
        useWhen: "an import is left over.",
        location: "A cursor on the imported name.",
        preconditions: "Removing it does not stop a module from running.",
        commonRefusals: ["binding-is-used", "import-has-side-effects", "not-an-import"],
    },
    "introduce-guard-clause": {
        summary: "Un-nests an `if` by leaving the function or loop early.",
        useWhen: "the main path of a function is indented inside a condition.",
        location: "A cursor on the `if` keyword.",
        preconditions: "The `if` is the last statement of a function or loop body.",
        commonRefusals: ["no-guard-form"],
    },
    "move-to-module-level": {
        summary: "Moves a nested function that captures nothing to module level.",
        useWhen: "a nested function does not need the function around it, and should be testable.",
        location: "A cursor on the nested function's name.",
        preconditions: "It uses nothing of the enclosing scopes, and is only called, not passed around.",
        commonRefusals: ["captures-variable", "method-used-as-value", "not-a-nested-function"],
    },
    "remove-dead-assignment": {
        summary: "Deletes an assignment to a local variable that is never read.",
        useWhen: "a value is computed into a variable and never used.",
        location: "A cursor on the variable's name in the assignment or declaration.",
        preconditions: "Evaluating the value has no effect and cannot throw.",
        commonRefusals: ["not-a-dead-assignment", "value-has-effects"],
    },
    "replace-parameter-with-value": {
        summary: "Drops a parameter that every call passes the same literal, and assigns the literal in the body.",
        useWhen: "a parameter offers a choice that nobody makes.",
        location: "A cursor on the parameter's name.",
        preconditions: "Every use of the function is a call that passes the same literal.",
        commonRefusals: ["argument-not-same-literal", "not-a-parameter", "method-used-as-value"],
    },
    "return-from-each-branch": {
        summary: "Returns the value from each branch instead of assigning a variable that is then returned.",
        useWhen: "each branch only sets a variable that is returned right after.",
        location: "A cursor on the variable's name in the `return` or in a branch's assignment.",
        preconditions: "Every branch, with a final `else`, ends with the assignment, and nothing else can see it.",
        commonRefusals: ["not-a-branch-assignment", "variable-may-be-observed"],
    },
    "unroll-loop": {
        summary: "Replaces a small loop with a copy of its body per value.",
        useWhen: "a loop over a few fixed values treats some of them differently.",
        location: "A cursor on the `for` keyword.",
        preconditions: "A short loop over literals whose body does not assign or redeclare the loop variable.",
        commonRefusals: ["not-an-unrollable-loop", "iteration-may-be-patched"],
    },
    "convert-to-instance-method": {
        summary: "Makes a function a method of the class whose instance every call passes as the receiver.",
        useWhen: "a function works mostly on one of its parameters, whose class is yours to change.",
        location: "A cursor on the function's name.",
        preconditions: "A top-level function whose first parameter is a class of the same file, only ever called.",
        commonRefusals: ["not-convertible", "receiver-may-be-null", "method-used-as-value"],
    },
    "move-to-module": {
        summary: "Moves a module-level function to another module.",
        useWhen: "a function belongs with the code of another module.",
        location: "A cursor on the function's name in its declaration.",
        preconditions:
            "The function uses nothing declared in the workspace, and its file already imports the target outside any cycle.",
        commonRefusals: ["depends-on-module", "import-would-change-load-order", "caller-info-would-change"],
    },
    "inline-function": {
        summary: "Replaces one call with the function's body; the function stays.",
        useWhen: "the body says as much as the name, or one call needs its own version of the code.",
        location: "A cursor on the function's name in the call.",
        preconditions: "The body means the same at the call, and the arguments are evaluated as before.",
        commonRefusals: ["not-inlinable", "evaluation-order", "not-a-function"],
    },
    "extract-object-from-arguments": {
        summary: "Groups parameters into a new type, and updates the calls.",
        useWhen: "the same parameters travel together, or the list is too long to read.",
        location: "A cursor on the function's name.",
        preconditions: "A function declaration whose every use is a call, with parameters next to each other.",
        commonRefusals: ["not-a-function", "method-used-as-value", "evaluation-order"],
    },
    "replace-duplicate-method": {
        summary: "Calls the identical function `keep` instead of the duplicate, and deletes the duplicate.",
        useWhen: "two functions are the same but for their names, comments and layout.",
        location: "A cursor on the duplicate's name; `options.keep` locates the function to keep.",
        preconditions: "Both are functions next to each other, identical apart from their names.",
        commonRefusals: ["not-a-duplicate", "method-used-as-value"],
    },
    "change-comment": {
        summary: "Replaces a comment with another one, and proves that the program stays the same.",
        useWhen:
            "a comment is wrong, stale or badly put. The caller decides so, and gives the new text; the tool can't tell whether it is true.",
        location:
            "A range: exactly one whole comment, which is a block comment, or all the line comments on consecutive lines that start in the same column.",
        preconditions:
            "The compiler reads the same code before and after, and neither comment is one that it or a bundler reads, such as `// @ts-ignore`.",
        commonRefusals: ["not-one-whole-comment", "new-text-not-one-comment", "comment-read-by-language"],
    },
    "remove-comment": {
        summary: "Deletes a comment, and proves that the program stays the same.",
        useWhen: "a comment says only what the code says, or is no longer true.",
        location:
            "A range: exactly one whole comment, as for change_comment, which is the one to use to drop only some lines.",
        preconditions:
            "The compiler reads the same code before and after, and the comment is none that it or a bundler reads, such as `// @ts-ignore`.",
        commonRefusals: ["not-one-whole-comment", "comment-read-by-language", "code-would-change"],
    },
};
