# Refusals and limitations

Each refusal has a code, listed in [refusal-codes.md](../refusal-codes.md).

A refactoring that drops a comment succeeds with the warning `comment-lost`, at the comment.
Only a comment that the compiler or a bundler acts on, such as `// @ts-ignore`, `/// <reference …>`, or `/* @__PURE__ */`, is refused (`comment-would-be-lost`).
[Change Comment and Remove Comment](change-comment.md) are for changing the comment itself, so they don't report it.

See [limitations](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/limitations.md) for what is out of scope, such as reflection, serialization by name, and updating comments and strings.
Rename warns when a string literal equals the old name.

The other projects of the same Git repository are changed too: when a refactoring changes something that other files can use, the tool looks for every `tsconfig*.json` and `jsconfig*.json`, such as one for the tests, and makes the change in each project that has the declaration.
It refuses when one of them refuses, or uses a build's output instead of the source.
It also refuses when JavaScript that no tsconfig lists loads the changed code, or what a build writes for it, and mentions the name.

Code outside the repository is not updated.
A refactoring that renames, removes, moves, or re-signs what a module exports or a script declares globally, or a member of it that is not private, succeeds with the warning `visible-outside-workspace`.
Like C#'s `typeof(T).Name`, these observe names as text and are not detected:

- a function's or class's `name` property, such as `User.name` or `this.constructor.name`, including a name a function expression takes from the variable it initializes, which Extract Method and Extract Non-capturing Lambda / IIFE change when the selection is exactly that expression;
- the number of a function's parameters, such as `f.length`;
- the keys of an object, such as through `Object.keys`, `JSON.stringify`, or `for…in`, after renaming a property;
- the reverse mapping of a numeric `enum`;
- the names of a module's exports after Rename, such as through `Object.keys(module)`;
- a name that is put together at run time, such as `key in object` after Rename;
- the source of a function, such as `work.toString()` to run it somewhere else, which has its comments in it;
- values that reach a renamed property's type without the compiler seeing it, such as through `as` assertions, `JSON.parse`, or a parameter of type `any` in a package.

Types are trusted to tell numbers, strings and booleans from objects, except where the workspace asserts that an object is one of them.
An object that gets such a type in another way, such as through a value of type `any`, is not detected.

The rules of frameworks, test tools and libraries are not known to the tool, as each has its own.
So a test that replaces a module by its path, or gives other exports by their names, such as with `mock.module` of `node:test`, `jest.mock`, `vi.mock` or a file in `__mocks__`, may break after a move or a rename, or run the real code instead of the mock; run the tests after the change.
