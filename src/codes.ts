/**
 * The one list of the refusal and warning codes, with their explanations.
 * `refusal-codes.md` shows the summaries; a test checks that it matches this file.
 */
export interface CodeExplanation {
    /** What the tool found. */
    summary: string;
    /** Why going on could change behavior. */
    why: string;
    /** What the caller can do, most useful first. */
    nextSteps: string[];
    example?: string;
}

export const refusals = {
    "not-a-git-repository": {
        summary: "`--commit`: the workspace is not in a git work tree, or git can't be run.",
        why: "There is nothing to commit to.",
        nextSteps: ["Use `--apply` instead of `--commit`, or put the project under version control first."],
    },
    "uncommitted-changes": {
        summary:
            "`--commit`: a file to edit, or another file that the workspace is built from, is not committed as it is on disk, or a merge or cherry-pick is in progress.",
        why: "The commit would mix other changes into the refactoring, or lack changes that it was checked with.",
        nextSteps: [
            "Commit or stash those changes, or finish the merge or cherry-pick, then retry.",
            "Use `--apply` instead of `--commit`, and tell the user.",
        ],
    },
    "input-has-errors": {
        summary: "A file of the program has a syntax error.",
        why: "In a file that does not parse, a use can be missed or mean something else than in the program that runs.",
        nextSteps: ["Fix the syntax error at the location of the refusal, then retry."],
    },
    "no-symbol": {
        summary: "There is no renameable symbol at the cursor.",
        why: "Without a symbol there is nothing to rename or move.",
        nextSteps: [
            "Put the cursor on the name of a declaration or of a use of it; give a `selectionPattern` with a group around that name.",
        ],
    },
    "not-renameable": {
        summary:
            "The symbol can't be renamed: it is declared or referenced outside the workspace, such as in the standard library or a package.",
        why: "Code that the tool can't edit would still use the old name.",
        nextSteps: [
            "Rename a declaration of your own instead, or add the files that declare and use the symbol to the tsconfig.",
        ],
    },
    "invalid-identifier": {
        summary:
            "The new name is not a valid identifier, is a reserved word for a symbol other than a member, or doesn't match whether the old name is a private name (`#name`). Extract Method: the name is not an identifier, or is a keyword, `eval` or `arguments`.",
        why: "The result would not compile, or would mean something else.",
        nextSteps: ["Choose another name."],
    },
    "conflicting-declaration": {
        summary:
            "The new name collides with an existing declaration, or with a member of a base or derived type, which the renamed member would override or be overridden by. Extract Method: the file already declares or uses the new name (as a `#` name, for a method), a declaration with the name is visible in the file, such as a global, or the selection uses `this` and also the name `self`.",
        why: "Two declarations with one name would not compile, or one would take the other's place without any error.",
        nextSteps: ["Choose another name.", "Rename the other declaration first."],
    },
    "would-introduce-errors": {
        summary: "The change would introduce compile errors that are not a declaration conflict.",
        why: "A program that does not compile can't keep its behavior.",
        nextSteps: ["Choose another name or selection.", "Fix the errors the workspace already has, then retry."],
    },
    "binding-would-change": {
        summary:
            "After the rename, a reference would bind to a different symbol, such as when a name is captured, or a declaration would merge with another of the same meaning.",
        why: "A reference would silently mean something else, so the program could do something else.",
        nextSteps: ["Choose another name.", "Rename the declaration that would capture the reference first."],
    },
    "runtime-protocol-name": {
        summary:
            "Rename: the member's old or new name is one the runtime or common libraries look up by spelling (such as `toString`, `then`, `next`, or `toJSON`), is `key`, `ref` or `children` near JSX, or an export is or becomes `then`. Make Method Static, Convert to Instance Method, Move Static Member: the member's name is one of these. Rename of another symbol, Extract Constant, Extract Variable: the new name is one the module system or the compiler's emitted code uses. Move to Module Level, Move to Module: the function's name is one of those. Inline Function: the name of a parameter or local of the function is one of those. Make Method Static: the receiver's name is one of those. Extract Method: the new name is such a name, starts with `__`, or is one the module system or the compiler's emitted code uses (such as `exports`, `Object`, or the JSX factory in a JSX file); or the selection assigns a variable named `__proto__` and another one, which would be returned in an object literal.",
        why: "Code outside what the compiler sees calls or reads these by spelling, so a change of name or of where the member is changes what runs.",
        nextSteps: ["Choose another name.", "Leave this member as it is."],
    },
    "dynamic-access-possible": {
        summary:
            "Rename (and Make Method Static, Move Static Member for an access through `any` or `unknown`): a member, or for an exported symbol anything, with the old or new name is accessed on a value of type `any` or `unknown`, which may be the renamed member, or a file the rename edits calls `eval` directly.",
        why: "The access may be to the renamed member, and would then miss it after the change.",
        nextSteps: [
            "Give the value a type that says what it is, instead of `any` or `unknown`, then retry.",
            "For Rename, `allowDynamicAccess` (`--allow-dynamic-access`) renames anyway and warns at each such use; the behavior can change, so ask the user first.",
        ],
    },
    "string-names-symbol": {
        summary:
            "Rename, Make Method Static, Move Static Member: a string equal to the member's old name is used where property names reach the runtime as text (the left side of `in`, a bracket access, a string literal type), or a computed key's type includes the old name; the string is passed to a function together with an object that has the member, as in `Object.defineProperty(order, \"total\", …)`; a string with the new name is looked for with `in` or `Object.hasOwn`; or the member has a decorator.",
        why: "The string would keep the old name, and the code that uses it would no longer find the member.",
        nextSteps: [
            "Replace the string with a use the compiler can follow, such as dot access, then retry.",
            "For Rename, `allowDynamicAccess` (`--allow-dynamic-access`) renames anyway and warns; the behavior can change, so ask the user first.",
        ],
    },
    "structurally-related-type": {
        summary:
            "Rename, Move Static Member, Convert to Instance Method: an object (also a module's namespace, or a class) that gets or loses the member is used as another type with an optional member of the old or new name, or as one that code reads by that name through an index signature, such as `Record<string, number>`; its readers would lose or gain the value without a compile error. Rename: the object is copied into one with something else of the old or new name, as in `{ ...defaults, ...order }`.",
        why: "An optional property may be absent without an error, so its readers would silently get another value.",
        nextSteps: [
            "Give the two types' members different names first.",
            "Type the value so that it is not used as the other type.",
        ],
    },
    "invalid-selection": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the selection is not exactly one expression that has a value, or whole statements of one block, or the statements start with a string literal, which could be a directive, or it is inside an enum, a decorator, a type, a `with` statement, or an ambient declaration.",
        why: "Only such a selection can become a function whose call runs at the same time and in the same order.",
        nextSteps: [
            "Select one expression, or whole statements of one block, that leaves the construct out, or takes all of what it belongs to.",
        ],
    },
    "non-local-control-flow": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: `break`, `continue`, `yield`, or a label would cross the boundary of the function; or `return` would, other than in the last statements of the function's body, or with a value in a constructor, setter or async generator.",
        why: "A jump can't leave a function, so the code after the call would run when it did not before.",
        nextSteps: [
            "Select the whole loop, switch or labeled statement that the jump belongs to.",
            "Leave the jump outside the selection.",
        ],
    },
    "contains-await": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the selection contains `await` (outside a nested function).",
        why: "The new function would have to be asynchronous, which changes when the code after it runs.",
        nextSteps: ["Select code without `await`, such as what comes before or after it."],
    },
    "arguments-or-super": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the selection uses `arguments`, `super`, or `new.target`, which the specification does not let cross into the arrow function.",
        why: "These mean something else inside a new function.",
        nextSteps: ["Select code that does not use them."],
    },
    "direct-eval": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the selection, or a function around it, calls `eval` directly, which can see local variables by name.",
        why: "`eval` can read or write variables that the tool can't see move.",
        nextSteps: [
            "Select code in a function without a direct `eval`, or change the call first, which is a change of behavior to make on its own.",
        ],
    },
    "selection-is-reference": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the expression is used as a reference rather than a value: it is assigned to, deleted, called as a method (so it supplies `this`), or part of an optional chain.",
        why: "Passing or returning the value would assign to a copy, or call without its `this`.",
        nextSteps: ["Select the whole call or assignment, not the expression that is called or assigned."],
    },
    "expression-writes-variable": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the selected expression assigns a variable that would become a parameter, so only the copy would change.",
        why: "The assignment would be lost, because only the parameter would change.",
        nextSteps: ["Select the whole statement, so that the variable can be returned."],
    },
    "captured-variable": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: a variable crossing the boundary is assigned somewhere and also used by a closure, or the selection uses a parameter that `arguments` can alias, so code would see a stale copy.",
        why: "A parameter is a copy, so a later write by one side would not be seen by the other.",
        nextSteps: [
            "Select a range that includes the closure and every use of the variable.",
            "Select code that does not use the variable.",
        ],
    },
    "possible-temporal-dead-zone": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: a `let`, `const`, or class crossing the boundary may be read before it is initialized; passing it as an argument would throw earlier than the original.",
        why: "The call would throw a `ReferenceError` that the original did not, or at another point.",
        nextSteps: ["Select code that runs after the declaration, or include the declaration."],
    },
    "writes-lost-on-exception": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: inside a `try`, the selection assigns a variable declared outside it; an exception would lose the assignment, because the function returns values only when it completes.",
        why: "A handler would see the old value of the variable after an exception.",
        nextSteps: ["Select the whole `try` statement, or only statements that assign nothing declared outside it."],
    },
    "declaration-escapes": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: a `let`, `const`, or class declared in the selection is used after it, or a `using` declaration would be disposed when the function returns instead of at the end of its block.",
        why: "Code after the call could not see the declaration, or the resource would be disposed earlier.",
        nextSteps: [
            "Extend the selection to include every use of the declaration.",
            "Leave the declaration outside the selection.",
        ],
    },
    "hoisted-declaration": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the selection declares a `var` or a function, which is hoisted to the enclosing function.",
        why: "Code outside the selection could use the name, which would be gone.",
        nextSteps: [
            "Leave the declaration outside the selection.",
            "Declare it with `let` or `const` first, as a change of its own.",
        ],
    },
    "type-not-nameable": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: a type that has to be written out as a parameter or return type annotation can't be. Extract Method: also a type or type parameter that can't be named where the new function is declared, such as a type local to the enclosing function; the return type of a selection that returns included.",
        why: "Without the annotation the new function's types would be inferred differently, or not compile.",
        nextSteps: [
            "Move the type to module level so that it has a name there.",
            "Select code that does not need the type to be written out.",
        ],
    },
    "type-would-change": {
        summary:
            "Extract Non-capturing Lambda / IIFE, Extract Method: the call that replaces the expression would have a different type than the expression had. Extract Method: also an expression of the selection that would have a different type inside the new function. After a selection that returns, both: the enclosing function's signature or a moved expression's type would change.",
        why: "Another type can choose another overload or check less, so the program could mean something else.",
        nextSteps: [
            "Select a larger or smaller expression.",
            "Add an explicit type annotation where the type is inferred, then retry.",
        ],
    },
    "option-not-supported": {
        summary: 'An option value the tool does not support yet, such as Make Method Static\'s `pass: "members"`.',
        why: "The tool has no argument for this form being safe.",
        nextSteps: ["Leave the option out, or use a value the tool supports."],
    },
    "not-an-instance-method": {
        summary:
            "Make Method Static: the symbol is not an instance method with a body in a named class, or has decorators or overload signatures.",
        why: "Only a plain method has a form as a static method that is known to behave the same.",
        nextSteps: ["Put the cursor on an instance method that has a body, in a named class."],
    },
    "dynamic-dispatch": {
        summary:
            "Make Method Static: a related class or interface, or any interface or object type, has a member with the method's name, or the method is abstract, overrides another, or is called through `super`. Rename: a class whose base is not known, as in a mixin or for a package without types, has a member with the old or new name.",
        why: "A call could reach another method than this one, and a static call always reaches this one.",
        nextSteps: ["Rename the other members first if they are unrelated.", "Leave the method as it is."],
    },
    "generic-class": {
        summary: "Make Method Static: the class has type parameters, which a static method can't use.",
        why: "A static method can't see the class's type parameters.",
        nextSteps: ["Leave the method as it is."],
    },
    "receiver-may-be-null": {
        summary:
            "A call's receiver can't be proved to be an instance of the class: a null receiver would fail at a different point after the change, and another object could have another method, or none.",
        why: "A call that failed, or ran another method, would do something else after the change.",
        nextSteps: ["Check or narrow the receiver before the call, so that its type proves it is an instance."],
    },
    "class-name-not-in-scope": {
        summary: "The class's name doesn't refer to the class at a call site that would need it.",
        why: "The new call could not name the class, or would name something else.",
        nextSteps: ["Import the class, or rename what hides its name, then retry."],
    },
    "method-used-as-value": {
        summary:
            "The method is referenced other than by a plain call, such as a method reference or an optional call. Move to Module Level: also a function that is compared, stored or returned, because each run creates another object. A refactoring of an exported function: also its module used as a whole value, such as `Object.values(module)`, or another module that re-exports it by name.",
        why: "A use as a value would see another function, or lose its `this`, after the change.",
        nextSteps: [
            "Change the use to a plain call first, such as by wrapping it in an arrow function, which is a change to check on its own.",
        ],
    },
    "super-in-body": {
        summary: "Make Method Static: the method uses `super`.",
        why: "`super` has no meaning in a static method with a receiver parameter.",
        nextSteps: ["Leave the method as it is."],
    },
    "this-type": {
        summary:
            "Make Method Static: the method uses `this` as a type. Extract Method: the selection uses `this` as a type, or an expression has the polymorphic `this` type, which it would lose when `this` becomes `self`.",
        why: "The type would have no meaning, or another, where the code is moved.",
        nextSteps: ["Write the class's name as the type, if that is what is meant, then retry."],
    },
    "arguments-in-body": {
        summary: "The method uses `arguments`, whose contents would change.",
        why: "The code could read something else from `arguments`.",
        nextSteps: ["Use named parameters or a rest parameter first."],
    },
    "not-movable": {
        summary:
            "Move Static Member: the symbol is not a static method or field of a named class, or has decorators, overload signatures, or a computed or private name.",
        why: "Only a plain static method or field has a move that is known to behave the same.",
        nextSteps: ["Put the cursor on a static method or field of a named class."],
    },
    "target-not-found": {
        summary:
            "Move Static Member: the target file or class doesn't exist in the workspace, or is the member's own class.",
        why: "There is nowhere to move to.",
        nextSteps: [
            "Give `target` as `path/to/file.ts#ClassName`, relative to the workspace root, for a class that exists.",
        ],
    },
    "initialization-order": {
        summary:
            "Move Static Member: a reference runs, or could run, while modules or classes are being defined, when the target may not be defined yet. Extract Constant: another module of an import cycle could call the function before the constant is initialized.",
        why: "The member could be read before it has its value.",
        nextSteps: [
            "Move the reference inside a function that runs later.",
            "Choose a target that is defined before every use.",
        ],
    },
    "target-not-in-scope": {
        summary: "Move Static Member: the target class's name doesn't refer to it at a reference.",
        why: "The new reference could not name the target class.",
        nextSteps: ["Import the target class in that file, or rename what hides its name."],
    },
    "reference-not-through-class": {
        summary: "Move Static Member: a reference is not `ClassName.member`, or reaches a field through a subclass.",
        why: "The tool can't rewrite such a reference so that it is certain to mean the moved member.",
        nextSteps: ["Write the reference as `ClassName.member`, then retry."],
    },
    "import-would-be-removed": {
        summary:
            "A file's import would be left unused, so the compiler would drop it and its module would stop running there.",
        why: "The module would no longer be loaded, so its side effects would be lost.",
        nextSteps: ['Add a side-effect import, `import "./module.js";`, which keeps the module loaded, then retry.'],
    },
    "initializer-has-effects": {
        summary:
            "Move Static Member: the field's initializer, or the target's static initialization, is not a literal.",
        why: "The move would change when the effects happen.",
        nextSteps: ["Leave the field where it is."],
    },
    "this-in-static-member": {
        summary: "Move Static Member: the member uses `this` or `super`.",
        why: "`this` would be another class after the move.",
        nextSteps: ["Write the class's name instead of `this`, where they mean the same, then retry."],
    },
    "not-evaluated-once": {
        summary:
            "Extract Variable, Inline Variable: the expression might be evaluated zero or several times, or in a place with no statement before it (after a short-circuit operator, in a conditional's branch, a loop condition, a nested function, an optional chain, or an `else if`).",
        why: "A new statement before this one would evaluate the expression a different number of times.",
        nextSteps: [
            "Select an expression that is always evaluated exactly once.",
            "Restructure into a block with braces first.",
        ],
    },
    "evaluation-order": {
        summary:
            "Extract Variable, Inline Variable: something evaluated before the expression in its statement is not provably independent of it.",
        why: "Evaluating the expression first could reorder effects or give another value.",
        nextSteps: ["Extract what is evaluated before it first, from left to right."],
    },
    "not-a-literal": {
        summary:
            "Extract Constant: the selection is not exactly one number, string, template without substitutions, boolean, or `null` literal.",
        why: "Only a literal is certain to give the same value wherever it is read.",
        nextSteps: ["Select one literal, without what surrounds it."],
    },
    "literal-position": {
        summary:
            "Extract Constant: the literal is where a name would not mean the same, such as a directive, a property name, a type, a module specifier, a case label, or a template.",
        why: "The compiler or runtime reads the literal itself here.",
        nextSteps: ["Leave the literal as it is."],
    },
    "not-a-module": {
        summary:
            "Extract Constant, Extract Method: the file is a script, so the constant or the new function would become a global.",
        why: "A new top-level name in a script is shared with other scripts.",
        nextSteps: ["Make the file a module, with an `import` or `export`, as a change of its own."],
    },
    "not-inlinable": {
        summary:
            "Inline Variable: the symbol is not a `const` with one declarator, an initializer and no type annotation, or a use can't be replaced by the value, or the variable has no use.",
        why: "The uses can't all be replaced with the same meaning.",
        nextSteps: ["Put the cursor on a `const` with one declarator, an initializer and no type annotation."],
    },
    "initializer-not-stable": {
        summary:
            "Inline Variable: the initializer has effects or might change, and is not used exactly once in the statement right after its declaration.",
        why: "The value could be computed at another time, or more or fewer times.",
        nextSteps: ["Leave the variable as it is, or use it once, in the next statement."],
    },
    "comment-would-be-lost": {
        summary:
            "The change would delete a comment that is a directive to the compiler or a bundler, such as `// @ts-ignore` or `/// <reference>`. Other comments are dropped with the warning `comment-lost`.",
        why: "The directive changes how the code is compiled.",
        nextSteps: ["Move or remove the directive first, as a change of its own."],
    },
    "not-one-whole-comment": {
        summary:
            "Change Comment, Remove Comment: the range is not exactly one whole comment. All line comments on consecutive lines that start in the same column are one, unless a tool reads one of them.",
        why: "The rest of the comment would be left without its beginning or end.",
        nextSteps: [
            "Select the whole comment, which the message shows.",
            "To drop only some of its lines, use Change Comment with the lines that stay.",
        ],
    },
    "new-text-not-one-comment": {
        summary: "Change Comment: the new text is empty, or would not be one whole comment in the file.",
        why: "It would add code, hide code, or become one comment with another one beside it.",
        nextSteps: [
            "Give one block comment, or lines that all start with `//`, or all with `///`.",
            "Use Remove Comment to delete the comment.",
        ],
        example: "`// a` above another `//` comment in the same column would become one comment with it.",
    },
    "comment-unchanged": {
        summary: "Change Comment: the comment already has the new text.",
        why: "There is nothing to change.",
        nextSteps: ["Leave it, or give another text."],
    },
    "comment-read-by-language": {
        summary:
            "Change Comment, Remove Comment: the compiler, a bundler or a runtime reads the old or the new comment, such as `// @ts-ignore` or `/* @__PURE__ */`, or the edit would make another such comment apply to other code.",
        why: "Such a comment can change what the compiler accepts, or what the built program does.",
        nextSteps: ["Keep the comment as it is, or change it by hand as a change of its own, and tell the user."],
    },
    "code-would-change": {
        summary:
            "Change Comment, Remove Comment: the compiler would read or write other code, for example because a block comment on several lines ends the statement after `return`.",
        why: "The program could do something else.",
        nextSteps: ["Give a new text with as many lines as the old one.", "Leave the comment."],
        example:
            "In `return /* … */ total;` with a comment on several lines, the function returns nothing; without the comment it returns `total`.",
    },
    "binding-is-used": {
        summary: "Remove Unused Import: the name the import binds is used.",
        why: "Removing the import would break the uses.",
        nextSteps: ["Remove the uses first, or leave the import."],
    },
    "not-an-import": {
        summary:
            "Remove Unused Import: the cursor is not on a name that an import declaration binds, or the import has attributes.",
        why: "There is no import to remove.",
        nextSteps: ["Put the cursor on the name that the import declares."],
    },
    "import-has-side-effects": {
        summary:
            "Remove Unused Import: the import may be kept at run time (JavaScript, compiler options that keep imports as written, or a file that Node.js can run itself), so removing one would stop its module from running.",
        why: "The module's top-level code would no longer run.",
        nextSteps: [
            'Keep the import, or replace it with `import "./module.js";` if only its side effects are needed, after checking that yourself.',
        ],
    },
    "not-a-dead-assignment": {
        summary:
            "Remove Dead Assignment: the cursor is not on the name of a single-variable declaration with a value or on the target of a plain assignment statement, or it is not a local variable, or the statement is not directly in a block.",
        why: "Only such an assignment can be deleted safely.",
        nextSteps: ["Put the cursor on the variable's name in the assignment or declaration."],
    },
    "value-has-effects": {
        summary: "Remove Dead Assignment: evaluating the value might have an effect, throw, or depend on state.",
        why: "Deleting the assignment would delete the effect too.",
        nextSteps: ["Keep the assignment."],
    },
    "not-a-branch-assignment": {
        summary:
            "Return from Each Branch: the cursor, the if chain, or the return after it does not have the supported shape: every branch, with a final else, ends with a plain `name = value;`, and a bare `return name;` follows the if.",
        why: "Only this shape is known to return the same value in every case.",
        nextSteps: [
            "Give every branch, with a final `else`, a last statement `name = value;`, followed by `return name;`.",
        ],
    },
    "variable-may-be-observed": {
        summary:
            "Return from Each Branch: the variable is not local to the function, is used by a nested function, or can be read through `arguments`, or the if is inside a `try` with `finally` or a `with`.",
        why: "Code could still read the variable, which would no longer be assigned.",
        nextSteps: ["Leave the code as it is."],
    },
    "no-guard-form": {
        summary:
            "Introduce Guard Clause: no supported form applies: the if is not directly in a block, is not the last statement of a function or loop body without an else, or its if branch does not end with a jump when it has an else.",
        why: "No other shape is known to run the same statements.",
        nextSteps: ["Put the cursor on an `if` that is the last statement of a function or loop body."],
    },
    "not-an-unrollable-loop": {
        summary:
            "Unroll Loop: the cursor is not on the header of a `for` over an array literal of literals or a counting loop over integer literals, or the loop is too long, empty, or its body assigns or redeclares the loop variable.",
        why: "Only for such a loop is the number and order of passes known.",
        nextSteps: ["Put the cursor on the `for` of a short loop over literals."],
    },
    "iteration-may-be-patched": {
        summary:
            "Unroll Loop: the workspace mentions a prototype or an iterator, which could change how the array literal is iterated.",
        why: "A patched iterator could give other values than the literals written.",
        nextSteps: ["Use a counting loop over integer literals instead."],
    },
    "not-a-parameter": {
        summary:
            "Replace Parameter with Value: the cursor is not on a plain parameter of a called function declaration, or the parameter is optional, defaulted, rest, or read by a later parameter's default.",
        why: "Only a plain required parameter gets its value from every call alone.",
        nextSteps: ["Put the cursor on such a parameter of a function declaration."],
    },
    "argument-not-same-literal": {
        summary:
            "Replace Parameter with Value: a call spreads its arguments, leaves the argument out, or passes something other than the same literal as every other call.",
        why: "The parameter's value differs between calls, so no one value can replace it.",
        nextSteps: ["Make every call pass the same literal, or leave the parameter."],
    },
    "not-a-nested-function": {
        summary:
            "Move to Module Level: the cursor is not on a nested function declaration that is defined once, outside the module level.",
        why: "There is nothing to move.",
        nextSteps: ["Put the cursor on the name of a function declared inside another."],
    },
    "captures-variable": {
        summary:
            "Move to Module Level: the function uses a variable, type, `super`, or other name from an enclosing scope.",
        why: "At module level the name would mean something else, or nothing.",
        nextSteps: ["Pass what the function uses as parameters first."],
    },
    "not-a-function": {
        summary:
            "Extract Object from Arguments: the cursor is not on a function declaration with a body, or it has overloads.",
        why: "Only a plain function declaration is supported.",
        nextSteps: ["Put the cursor on the name of a function declaration with a body, without overloads."],
    },
    "not-a-duplicate": {
        summary:
            "Replace Duplicate Method: the cursor is not on a function declaration, the function to keep is not declared next to it, either is ambient, the duplicate is exported from a namespace, or the two are not identical apart from their names.",
        why: "The calls would run other code than before.",
        nextSteps: [
            "Make the two functions identical apart from their names, then retry.",
            "Give the function to keep as `keep`.",
        ],
    },
    "not-convertible": {
        summary:
            "Convert to Instance Method: the cursor is not on a same-file, top-level function declaration whose first parameter is the receiver, typed as a top-level class of the same file; or the body uses `this`, `super`, or uses the receiver where `this` would differ.",
        why: "No other function is known to behave the same as a method.",
        nextSteps: [
            "Make the receiver the first parameter of a top-level function, typed as a class of the same file.",
        ],
    },
    "depends-on-module": {
        summary:
            "Move to Module: the function uses a name declared in the workspace, which the target would need an import for.",
        why: "In the target the name would mean something else, or nothing.",
        nextSteps: ["Move what the function uses first, or pass it as a parameter."],
    },
    "import-would-change-load-order": {
        summary:
            "Move to Module: the function's file does not already import the target, the file is in an import cycle, or the existing import would be dropped by the compiler as type-only. Every refactoring: a file imports or exports something only for types, and after the change the compiler would keep that import.",
        why: "Modules would run their top-level code in another order.",
        nextSteps: ["Choose a target that the file already imports for a value, and that is in no import cycle."],
    },
    "not-in-function-body": {
        summary:
            "Extract Method: the selection is not inside the body of a function, method, constructor or accessor: it is at module level, or in a field initializer, a static block, or a parameter's default value.",
        why: "Elsewhere there is no function to put the call in.",
        nextSteps: ["Select code inside the body of a function, method, constructor or accessor."],
    },
    "enclosing-function-not-supported": {
        summary:
            'Extract Method: an enclosing function has a modifier, or a directive other than `"use strict"`, that the tool does not know to keep the moved code\'s behavior.',
        why: "The moved code could behave differently outside the function.",
        nextSteps: ["Select code in another function."],
    },
    "needs-enclosing-scope": {
        summary:
            "Extract Method: the selection uses a name that is not visible where the new function is declared, such as a local function, class or type of the enclosing function, or a member of a namespace.",
        why: "The new function could not see the name, or would see another one.",
        nextSteps: [
            "Move the declaration to module level first.",
            "Use Extract Non-capturing Lambda / IIFE, which stays in place.",
        ],
    },
    "class-not-supported": {
        summary:
            "Extract Method: the new function has to be a `static #` method, because the selection uses `this` or a private or protected member, but the class is a class expression, has no name, has a decorator, has its name hidden at the selection, the selection is in a computed member name, or the compiler options' target has no `#` names.",
        why: "The tool can't declare and call the method without changing what the code means.",
        nextSteps: [
            "Select code that does not use `this` or private members.",
            "Use Extract Non-capturing Lambda / IIFE, where the selection allows it.",
        ],
    },
    "this-may-be-uninitialized": {
        summary:
            "Extract Method: the selection uses `this` in the constructor of a derived class and is not after a `super(...)` statement of the constructor's body, so passing `this` could throw where the selection would not have read it.",
        why: "The program would throw where it did not.",
        nextSteps: ["Select code after the `super(...)` call."],
    },
    "file-not-type-checked": {
        summary:
            "Extract Method: the file has a `@ts-nocheck` comment, so the compiler would not report what the extraction breaks.",
        why: "The check of the result depends on the compiler's errors.",
        nextSteps: ["Remove `@ts-nocheck` and fix the errors first."],
    },
    "import-not-resolved": {
        summary:
            "The compiler doesn't find the file of an import of this project's own code (a relative path, a path alias, or a package of the workspace), or finds JavaScript that it doesn't read, and the refactoring changes something that other files can use. Or another project of the repository mentions what changes, but uses a build's output, or is too large to read.",
        why: "Uses in that file, or through that import, would be missed.",
        nextSteps: [
            "Make the import resolve: install the packages, generate the missing file, or correct the path.",
            "For JavaScript, set `allowJs` in the tsconfig, or write a declaration file for it.",
        ],
    },
    "target-is-frozen": {
        summary:
            "Move Static Member: the target class is passed to `Object.freeze`, `Object.seal` or `Object.preventExtensions`, and the member is a field.",
        why: "Assigning the field would throw after the move.",
        nextSteps: ["Move the field to another class."],
    },
    "caller-info-would-change": {
        summary:
            "Move Static Member, Move to Module: the moved code reads `__filename`, `__dirname`, or `import.meta`, which tell about its file. `allowCallerInfoChanges` (`--allow-caller-info-changes`) lifts it, with a warning.",
        why: "The program would see another path after the move.",
        nextSteps: [
            "Leave the code in its file.",
            "`allowCallerInfoChanges` (`--allow-caller-info-changes`) moves it anyway and warns; the behavior can change, so ask the user first.",
        ],
    },
    "experimental-refactoring": {
        summary:
            "The refactoring is experimental, and the request does not opt in with `experimental` (`--experimental` on the command line). Every refactoring of this tool is experimental.",
        why: "It might change behavior in cases nobody has found yet.",
        nextSteps: [
            "Tell the user, then opt in with `experimental` (`--experimental` on the command line, `options.experimental: true` in a request).",
            "Review the diff and run the tests afterwards.",
        ],
    },
    "selection-pattern-mismatch": {
        summary: "The selection pattern does not match what is at the location.",
        why: "The position or the pattern is wrong, so the tool could have changed other code than meant.",
        nextSteps: [
            "Correct the line and column, or leave them out and give a pattern with a capturing group.",
            "Do not loosen the pattern to something like `.*`.",
        ],
        example: 'location: { file: "a.ts", selectionPattern: "const (total) =" }',
    },
    "invalid-selection-pattern": {
        summary:
            "The selection pattern is not a JavaScript regular expression with the `u` flag, has more than one capturing group, or has none although no position is given.",
        why: "Without a clear target the tool can't check or find what to change.",
        nextSteps: [
            "Use one capturing group around the target and `(?:…)` for other groups, and escape characters such as `(`, `.` and `[`.",
        ],
    },
    "pattern-not-found": {
        summary: "The selection pattern matches nowhere in the file.",
        why: "There is nothing to act on, and the tool does not guess.",
        nextSteps: ["Read the file again and write the pattern for the code as it is now."],
    },
    "pattern-ambiguous": {
        summary: "The selection pattern matches more than once, and no position says which one is meant.",
        why: "Picking one could change other code than meant.",
        nextSteps: ["Add surrounding code to the pattern, outside the capturing group, or give a position."],
    },
    "internal-verification-failed": {
        summary: "The tool's own check of its result failed. This is a bug in the tool; please report it.",
        why: "The result would not be what the refactoring promises, so nothing was changed.",
        nextSteps: ["Report it: run `riktig-ts report-issue` and fill in the draft."],
    },
} satisfies Record<string, CodeExplanation>;

export const warnings = {
    "commit-failed": {
        summary: "`--commit` applied the change, but git did not commit it.",
        why: "The files are changed and staged, and are not in the history yet.",
        nextSteps: [
            "Read git's output in the message, fix the cause, and commit the staged files with the message in `commit`.",
        ],
    },
    "comment-lost": {
        summary: "A comment is dropped.",
        why: "The code is the same without it, but what it says would be gone.",
        nextSteps: ["Put the comment back where it belongs, if it still says something true."],
    },
    "tool-may-read-comment": {
        summary:
            "Change Comment, Remove Comment: the old or the new comment is one that a linter, a formatter, a test runner or another tool reads, such as `// eslint-disable-next-line`.",
        why: "The program is the same, but the tool may do something else.",
        nextSteps: ["Check that the tool still does what is wanted, or put the comment back."],
    },
    "visible-outside-workspace": {
        summary:
            "Code outside the workspace could be using a declaration that was renamed, removed, moved, or given another signature.",
        why: "Such code would no longer compile, or would do something else.",
        nextSteps: [
            "Tell the user.",
            "Find the callers outside the workspace and change them too, or add them to the tsconfig and refactor again from the original code.",
        ],
    },
    "string-mentions-name": {
        summary: "Rename: a string equals the old name.",
        why: "Strings are not renamed, so code or people that rely on this one still see the old name.",
        nextSteps: ["Check whether the string means the renamed symbol, and change it separately if it does."],
    },
    "dynamic-access-possible": {
        summary:
            "Rename with `allowDynamicAccess`: code may reach the renamed member by its spelling, through `any`, `unknown` or `eval`.",
        why: "Such code was not changed, so the program's behavior can change.",
        nextSteps: ["Check each such use, and tell the user."],
    },
    "string-names-symbol": {
        summary: "Rename with `allowDynamicAccess`: a string names the renamed member.",
        why: "The string was not changed, so the program's behavior can change.",
        nextSteps: ["Check each such string, and tell the user."],
    },
    "caller-info-would-change": {
        summary:
            "Moved code reads `__filename`, `__dirname`, or `import.meta`, and was moved because it was allowed to.",
        why: "It now tells about another file, so the program's behavior can change.",
        nextSteps: ["Check each such use, and tell the user."],
    },
} satisfies Record<string, CodeExplanation>;
