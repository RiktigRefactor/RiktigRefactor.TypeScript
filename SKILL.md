---
name: riktig-ts
description: Use when renaming, extracting, inlining, or moving TypeScript code. riktig-ts makes behavior-preserving refactorings, or refuses.
---

# riktig-ts

For the refactorings below, prefer this tool over editing by hand.
Every refactoring is a prototype: it might change behavior in cases that nobody has found yet.
Review the diff and run the tests after using one.
So every command needs `--experimental`, and without it refuses with `experimental-refactoring`.

## Refactorings

| Command | Location | What it does |
| --- | --- | --- |
| `rename --new-name NAME` | cursor | Renames a symbol and every reference to it across the workspace. |
| `extract-iife` | range | Wraps an expression or whole statements in an immediately-invoked function that captures nothing. |
| `extract-method --new-name NAME` | range | Moves an expression or whole statements into a new function, or a `static #` method when they use `this`, and calls it. |
| `make-method-static [--receiver-name NAME]` | cursor on the method | Makes a method static, taking its receiver as a parameter. |
| `move-static-member --target FILE#CLASS` | cursor on the member | Moves a static member to another class and updates its references. |
| `extract-variable --new-name NAME` | range on the expression | Assigns an expression to a new local just before its statement and uses the local in its place. |
| `extract-constant --new-name NAME` | range on the literal | Moves a literal to a new module-level constant. |
| `inline-variable` | cursor on the variable | Replaces the uses of a variable that is assigned once with its value. |
| `remove-unused-import` | cursor on the imported name | Deletes an import that nothing uses. |
| `introduce-guard-clause` | cursor on `if` | Un-nests an `if` by leaving early. |
| `move-to-module-level` | cursor on the function | Moves a nested function that captures nothing to module level. |
| `remove-dead-assignment` | cursor on the target | Deletes an assignment to a local that is never read. |
| `replace-parameter-with-value` | cursor on the parameter | Drops a parameter that every call passes the same literal, and assigns the literal in the body. |
| `return-from-each-branch` | cursor | Returns the value from each branch instead of assigning a variable that is then returned. |
| `unroll-loop` | cursor on `for` | Replaces a small loop with a copy of its body per value. |
| `convert-to-instance-method --receiver NAME` | cursor on the function | Makes a function a method of the class whose instance every call passes as `NAME`. |
| `move-to-module --target FILE` | cursor on the function | Moves a module-level function to another module. |
| `inline-function` | cursor on the call | Replaces a call with the function's body. |
| `extract-object-from-arguments --parameters A,B --type-name NAME` | cursor on the function | Groups parameters into a new type and updates the calls. |
| `replace-duplicate-method --keep-at LINE:COLUMN [--keep-file FILE]` | cursor on the duplicate | Calls the identical function at `--keep-at` instead, and deletes the duplicate. |

## Locations

```shell
riktig-ts rename --experimental --workspace tsconfig.json --file src/order.ts --at 12:5 --new-name total
riktig-ts extract-iife --experimental --workspace tsconfig.json --file src/order.ts --from 12:19 --to 12:30
```

The workspace is the set of files a `tsconfig.json` includes.
Lines and columns are 1-based; columns count Unicode scalar values.
`--to` is the position just after the selection.
Line and column numbers are easy to get wrong, and a wrong location can still succeed, preserving behavior while changing the wrong code.
Check the diff changes the code you meant before passing `--apply`.

## Results

By default the command prints a diff and writes nothing; `--apply` writes the files, and `--json` prints the result as JSON.
The exit code is 0 on success, 1 on a refusal, and 2 on an error.

A success can have warnings, on stderr or in `warnings`; tell the user about them.
`comment-lost` means that a comment was dropped; put it back where it belongs if it still says something true.
`visible-outside-workspace` means that code outside the workspace could be using a declaration that was renamed, removed, moved, or given another signature.

A refusal has a code, a message, usually a location, and sometimes a suggestion.
Change the selection or the code as it says, then retry.
Do not make the same change by hand to get around a refusal without telling the user that it is not verified.

## Reporting an issue

Report an issue when the output changed behavior or did not compile, the tool crashed, or a refusal looks wrong or its suggested next step did not help.

1. Cut the case down to a minimal standalone repro, without the user's own code.
2. Run `riktig-ts doctor --workspace tsconfig.json` to check the environment, and `riktig-ts report-issue` and fill in the draft.
3. Show the person the complete text.
4. Only after they approve, file it with `gh issue create --repo RiktigRefactor/RiktigRefactor.TypeScript --title ... --body-file ...`.
   Otherwise give them the issue URL: <https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/issues/new/choose>.

## Commits

Commit refactorings separately from behavior changes.
