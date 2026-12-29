# Refusal codes

The TypeScript tool defines its own refusal codes; the [specification](https://github.com/RiktigRefactor/riktigrefactor.spec) does not list any, except `internal-verification-failed`.
[`src/codes.ts`](src/codes.ts) is the source of truth for them, and for the longer guidance that `riktig-ts explain-refusal CODE` and the MCP tool `explain_refusal` give; a test checks that these tables match it.
Codes are stable, and messages may change.
A new code is listed in the release notes.

## Refusals

| Code | Meaning |
| --- | --- |
| `not-a-git-repository` | `--commit`: the workspace is not in a git work tree, or git can't be run. |
| `uncommitted-changes` | `--commit`: a file to edit, or another file that the workspace is built from, is not committed as it is on disk, or a merge or cherry-pick is in progress. |
| `input-has-errors` | A file of the program has a syntax error. |
| `no-symbol` | There is no renameable symbol at the cursor. |
| `not-renameable` | The symbol can't be renamed: it is declared or referenced outside the workspace, such as in the standard library or a package. |
| `invalid-identifier` | The new name is not a valid identifier, is a reserved word for a symbol other than a member, or doesn't match whether the old name is a private name (`#name`). Extract Method: the name is not an identifier, or is a keyword, `eval` or `arguments`. |
| `conflicting-declaration` | The new name collides with an existing declaration, or with a member of a base or derived type, which the renamed member would override or be overridden by. Extract Method: the file already declares or uses the new name (as a `#` name, for a method), a declaration with the name is visible in the file, such as a global, or the selection uses `this` and also the name `self`. |
| `would-introduce-errors` | The change would introduce compile errors that are not a declaration conflict. |
| `binding-would-change` | After the rename, a reference would bind to a different symbol, such as when a name is captured, or a declaration would merge with another of the same meaning. |
| `runtime-protocol-name` | Rename: the member's old or new name is one the runtime or common libraries look up by spelling (such as `toString`, `then`, `next`, or `toJSON`), is `key`, `ref` or `children` near JSX, or an export is or becomes `then`. Make Method Static, Convert to Instance Method, Move Static Member: the member's name is one of these. Rename of another symbol, Extract Constant, Extract Variable: the new name is one the module system or the compiler's emitted code uses. Move to Module Level, Move to Module: the function's name is one of those. Inline Function: the name of a parameter or local of the function is one of those. Make Method Static: the receiver's name is one of those. Extract Method: the new name is such a name, starts with `__`, or is one the module system or the compiler's emitted code uses (such as `exports`, `Object`, or the JSX factory in a JSX file); or the selection assigns a variable named `__proto__` and another one, which would be returned in an object literal. |
| `dynamic-access-possible` | Rename (and Make Method Static, Move Static Member for an access through `any` or `unknown`): a member, or for an exported symbol anything, with the old or new name is accessed on a value of type `any` or `unknown`, which may be the renamed member, or a file the rename edits calls `eval` directly. |
| `string-names-symbol` | Rename, Make Method Static, Move Static Member: a string equal to the member's old name is used where property names reach the runtime as text (the left side of `in`, a bracket access, a string literal type), or a computed key's type includes the old name; the string is passed to a function together with an object that has the member, as in `Object.defineProperty(order, "total", …)`; a string with the new name is looked for with `in` or `Object.hasOwn`; or the member has a decorator. |
| `structurally-related-type` | Rename, Move Static Member, Convert to Instance Method: an object (also a module's namespace, or a class) that gets or loses the member is used as another type with an optional member of the old or new name, or as one that code reads by that name through an index signature, such as `Record<string, number>`; its readers would lose or gain the value without a compile error. Rename: the object is copied into one with something else of the old or new name, as in `{ ...defaults, ...order }`. |
| `invalid-selection` | Extract Non-capturing Lambda / IIFE, Extract Method: the selection is not exactly one expression that has a value, or whole statements of one block, or the statements start with a string literal, which could be a directive, or it is inside an enum, a decorator, a type, a `with` statement, or an ambient declaration. |
| `non-local-control-flow` | Extract Non-capturing Lambda / IIFE, Extract Method: `break`, `continue`, `yield`, or a label would cross the boundary of the function; or `return` would, other than in the last statements of the function's body, or with a value in a constructor, setter or async generator. |
| `contains-await` | Extract Non-capturing Lambda / IIFE, Extract Method: the selection contains `await` (outside a nested function). |
| `arguments-or-super` | Extract Non-capturing Lambda / IIFE, Extract Method: the selection uses `arguments`, `super`, or `new.target`, which the specification does not let cross into the arrow function. |
| `direct-eval` | Extract Non-capturing Lambda / IIFE, Extract Method: the selection, or a function around it, calls `eval` directly, which can see local variables by name. |
| `selection-is-reference` | Extract Non-capturing Lambda / IIFE, Extract Method: the expression is used as a reference rather than a value: it is assigned to, deleted, called as a method (so it supplies `this`), or part of an optional chain. |
| `expression-writes-variable` | Extract Non-capturing Lambda / IIFE, Extract Method: the selected expression assigns a variable that would become a parameter, so only the copy would change. |
| `captured-variable` | Extract Non-capturing Lambda / IIFE, Extract Method: a variable crossing the boundary is assigned somewhere and also used by a closure, or the selection uses a parameter that `arguments` can alias, so code would see a stale copy. |
| `possible-temporal-dead-zone` | Extract Non-capturing Lambda / IIFE, Extract Method: a `let`, `const`, or class crossing the boundary may be read before it is initialized; passing it as an argument would throw earlier than the original. |
| `writes-lost-on-exception` | Extract Non-capturing Lambda / IIFE, Extract Method: inside a `try`, the selection assigns a variable declared outside it; an exception would lose the assignment, because the function returns values only when it completes. |
| `declaration-escapes` | Extract Non-capturing Lambda / IIFE, Extract Method: a `let`, `const`, or class declared in the selection is used after it, or a `using` declaration would be disposed when the function returns instead of at the end of its block. |
| `hoisted-declaration` | Extract Non-capturing Lambda / IIFE, Extract Method: the selection declares a `var` or a function, which is hoisted to the enclosing function. |
| `type-not-nameable` | Extract Non-capturing Lambda / IIFE, Extract Method: a type that has to be written out as a parameter or return type annotation can't be. Extract Method: also a type or type parameter that can't be named where the new function is declared, such as a type local to the enclosing function; the return type of a selection that returns included. |
| `type-would-change` | Extract Non-capturing Lambda / IIFE, Extract Method: the call that replaces the expression would have a different type than the expression had. Extract Method: also an expression of the selection that would have a different type inside the new function. After a selection that returns, both: the enclosing function's signature or a moved expression's type would change. |
| `option-not-supported` | An option value the tool does not support yet, such as Make Method Static's `pass: "members"`. |
| `not-an-instance-method` | Make Method Static: the symbol is not an instance method with a body in a named class, or has decorators or overload signatures. |
| `dynamic-dispatch` | Make Method Static: a related class or interface, or any interface or object type, has a member with the method's name, or the method is abstract, overrides another, or is called through `super`. Rename: a class whose base is not known, as in a mixin or for a package without types, has a member with the old or new name. |
| `generic-class` | Make Method Static: the class has type parameters, which a static method can't use. |
| `receiver-may-be-null` | A call's receiver can't be proved to be an instance of the class: a null receiver would fail at a different point after the change, and another object could have another method, or none. |
| `class-name-not-in-scope` | The class's name doesn't refer to the class at a call site that would need it. |
| `method-used-as-value` | The method is referenced other than by a plain call, such as a method reference or an optional call. Move to Module Level: also a function that is compared, stored or returned, because each run creates another object. A refactoring of an exported function: also its module used as a whole value, such as `Object.values(module)`, or another module that re-exports it by name. |
| `super-in-body` | Make Method Static: the method uses `super`. |
| `this-type` | Make Method Static: the method uses `this` as a type. Extract Method: the selection uses `this` as a type, or an expression has the polymorphic `this` type, which it would lose when `this` becomes `self`. |
| `arguments-in-body` | The method uses `arguments`, whose contents would change. |
| `not-movable` | Move Static Member: the symbol is not a static method or field of a named class, or has decorators, overload signatures, or a computed or private name. |
| `target-not-found` | Move Static Member: the target file or class doesn't exist in the workspace, or is the member's own class. |
| `initialization-order` | Move Static Member: a reference runs, or could run, while modules or classes are being defined, when the target may not be defined yet. Extract Constant: another module of an import cycle could call the function before the constant is initialized. |
| `target-not-in-scope` | Move Static Member: the target class's name doesn't refer to it at a reference. |
| `reference-not-through-class` | Move Static Member: a reference is not `ClassName.member`, or reaches a field through a subclass. |
| `import-would-be-removed` | A file's import would be left unused, so the compiler would drop it and its module would stop running there. |
| `initializer-has-effects` | Move Static Member: the field's initializer, or the target's static initialization, is not a literal. |
| `this-in-static-member` | Move Static Member: the member uses `this` or `super`. |
| `not-evaluated-once` | Extract Variable, Inline Variable: the expression might be evaluated zero or several times, or in a place with no statement before it (after a short-circuit operator, in a conditional's branch, a loop condition, a nested function, an optional chain, or an `else if`). |
| `evaluation-order` | Extract Variable, Inline Variable: something evaluated before the expression in its statement is not provably independent of it. |
| `not-a-literal` | Extract Constant: the selection is not exactly one number, string, template without substitutions, boolean, or `null` literal. |
| `literal-position` | Extract Constant: the literal is where a name would not mean the same, such as a directive, a property name, a type, a module specifier, a case label, or a template. |
| `not-a-module` | Extract Constant, Extract Method: the file is a script, so the constant or the new function would become a global. |
| `not-inlinable` | Inline Variable: the symbol is not a `const` with one declarator, an initializer and no type annotation, or a use can't be replaced by the value, or the variable has no use. |
| `initializer-not-stable` | Inline Variable: the initializer has effects or might change, and is not used exactly once in the statement right after its declaration. |
| `comment-would-be-lost` | The change would delete a comment that is a directive to the compiler or a bundler, such as `// @ts-ignore` or `/// <reference>`. Other comments are dropped with the warning `comment-lost`. |
| `not-one-whole-comment` | Change Comment, Remove Comment: the range is not exactly one whole comment. All line comments on consecutive lines that start in the same column are one, unless a tool reads one of them. |
| `new-text-not-one-comment` | Change Comment: the new text is empty, or would not be one whole comment in the file. |
| `comment-unchanged` | Change Comment: the comment already has the new text. |
| `comment-read-by-language` | Change Comment, Remove Comment: the compiler, a bundler or a runtime reads the old or the new comment, such as `// @ts-ignore` or `/* @__PURE__ */`, or the edit would make another such comment apply to other code. |
| `code-would-change` | Change Comment, Remove Comment: the compiler would read or write other code, for example because a block comment on several lines ends the statement after `return`. |
| `binding-is-used` | Remove Unused Import: the name the import binds is used. |
| `not-an-import` | Remove Unused Import: the cursor is not on a name that an import declaration binds, or the import has attributes. |
| `import-has-side-effects` | Remove Unused Import: the import may be kept at run time (JavaScript, compiler options that keep imports as written, or a file that Node.js can run itself), so removing one would stop its module from running. |
| `not-a-dead-assignment` | Remove Dead Assignment: the cursor is not on the name of a single-variable declaration with a value or on the target of a plain assignment statement, or it is not a local variable, or the statement is not directly in a block. |
| `value-has-effects` | Remove Dead Assignment: evaluating the value might have an effect, throw, or depend on state. |
| `not-a-branch-assignment` | Return from Each Branch: the cursor, the if chain, or the return after it does not have the supported shape: every branch, with a final else, ends with a plain `name = value;`, and a bare `return name;` follows the if. |
| `variable-may-be-observed` | Return from Each Branch: the variable is not local to the function, is used by a nested function, or can be read through `arguments`, or the if is inside a `try` with `finally` or a `with`. |
| `no-guard-form` | Introduce Guard Clause: no supported form applies: the if is not directly in a block, is not the last statement of a function or loop body without an else, or its if branch does not end with a jump when it has an else. |
| `not-an-unrollable-loop` | Unroll Loop: the cursor is not on the header of a `for` over an array literal of literals or a counting loop over integer literals, or the loop is too long, empty, or its body assigns or redeclares the loop variable. |
| `iteration-may-be-patched` | Unroll Loop: the workspace mentions a prototype or an iterator, which could change how the array literal is iterated. |
| `not-a-parameter` | Replace Parameter with Value: the cursor is not on a plain parameter of a called function declaration, or the parameter is optional, defaulted, rest, or read by a later parameter's default. |
| `argument-not-same-literal` | Replace Parameter with Value: a call spreads its arguments, leaves the argument out, or passes something other than the same literal as every other call. |
| `not-a-nested-function` | Move to Module Level: the cursor is not on a nested function declaration that is defined once, outside the module level. |
| `captures-variable` | Move to Module Level: the function uses a variable, type, `super`, or other name from an enclosing scope. |
| `not-a-function` | Extract Object from Arguments: the cursor is not on a function declaration with a body, or it has overloads. |
| `not-a-duplicate` | Replace Duplicate Method: the cursor is not on a function declaration, the function to keep is not declared next to it, either is ambient, the duplicate is exported from a namespace, or the two are not identical apart from their names. |
| `not-convertible` | Convert to Instance Method: the cursor is not on a same-file, top-level function declaration whose first parameter is the receiver, typed as a top-level class of the same file; or the body uses `this`, `super`, or uses the receiver where `this` would differ. |
| `depends-on-module` | Move to Module: the function uses a name declared in the workspace, which the target would need an import for. |
| `import-would-change-load-order` | Move to Module: the function's file does not already import the target, the file is in an import cycle, or the existing import would be dropped by the compiler as type-only. Every refactoring: a file imports or exports something only for types, and after the change the compiler would keep that import. |
| `not-in-function-body` | Extract Method: the selection is not inside the body of a function, method, constructor or accessor: it is at module level, or in a field initializer, a static block, or a parameter's default value. |
| `enclosing-function-not-supported` | Extract Method: an enclosing function has a modifier, or a directive other than `"use strict"`, that the tool does not know to keep the moved code's behavior. |
| `needs-enclosing-scope` | Extract Method: the selection uses a name that is not visible where the new function is declared, such as a local function, class or type of the enclosing function, or a member of a namespace. |
| `class-not-supported` | Extract Method: the new function has to be a `static #` method, because the selection uses `this` or a private or protected member, but the class is a class expression, has no name, has a decorator, has its name hidden at the selection, the selection is in a computed member name, or the compiler options' target has no `#` names. |
| `this-may-be-uninitialized` | Extract Method: the selection uses `this` in the constructor of a derived class and is not after a `super(...)` statement of the constructor's body, so passing `this` could throw where the selection would not have read it. |
| `file-not-type-checked` | Extract Method: the file has a `@ts-nocheck` comment, so the compiler would not report what the extraction breaks. |
| `import-not-resolved` | The compiler doesn't find the file of an import of this project's own code (a relative path, a path alias, or a package of the workspace), or finds JavaScript that it doesn't read, and the refactoring changes something that other files can use. Or another project of the repository mentions what changes, but uses a build's output, or is too large to read. |
| `target-is-frozen` | Move Static Member: the target class is passed to `Object.freeze`, `Object.seal` or `Object.preventExtensions`, and the member is a field. |
| `caller-info-would-change` | Move Static Member, Move to Module: the moved code reads `__filename`, `__dirname`, or `import.meta`, which tell about its file. `allowCallerInfoChanges` (`--allow-caller-info-changes`) lifts it, with a warning. |
| `experimental-refactoring` | The refactoring is experimental, and the request does not opt in with `experimental` (`--experimental` on the command line). Every refactoring of this tool is experimental. |
| `selection-pattern-mismatch` | The selection pattern does not match what is at the location. |
| `invalid-selection-pattern` | The selection pattern is not a JavaScript regular expression with the `u` flag, has more than one capturing group, or has none although no position is given. |
| `pattern-not-found` | The selection pattern matches nowhere in the file. |
| `pattern-ambiguous` | The selection pattern matches more than once, and no position says which one is meant. |
| `internal-verification-failed` | The tool's own check of its result failed. This is a bug in the tool; please report it. |

## Warnings

| Code | Meaning |
| --- | --- |
| `commit-failed` | `--commit` applied the change, but git did not commit it. |
| `comment-lost` | A comment is dropped. |
| `tool-may-read-comment` | Change Comment, Remove Comment: the old or the new comment is one that a linter, a formatter, a test runner or another tool reads, such as `// eslint-disable-next-line`. |
| `visible-outside-workspace` | Code outside the workspace could be using a declaration that was renamed, removed, moved, or given another signature. |
| `string-mentions-name` | Rename: a string equals the old name. |
| `dynamic-access-possible` | Rename with `allowDynamicAccess`: code may reach the renamed member by its spelling, through `any`, `unknown` or `eval`. |
| `string-names-symbol` | Rename with `allowDynamicAccess`: a string names the renamed member. |
| `caller-info-would-change` | Moved code reads `__filename`, `__dirname`, or `import.meta`, and was moved because it was allowed to. |
