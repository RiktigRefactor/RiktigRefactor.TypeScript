---
name: riktig-ts
description: Use when renaming, extracting, inlining, or moving TypeScript code. riktig-ts makes behavior-preserving refactorings, or refuses.
---

# riktig-ts

For the refactorings below, prefer this tool over editing by hand.
Every refactoring is experimental: it may change behavior of your program in cases that nobody has found yet.
Review the diff and run the tests after using one.
So every command needs `--experimental`, and without it refuses with `experimental-refactoring`.

## When to refactor

A refactoring changes how code is written, not what it does.
[When and why to refactor](https://raw.githubusercontent.com/RiktigRefactor/RiktigRefactor.Spec/main/refactorings/when-and-why.md) says what each one gains, and when to leave the code alone.

- Use the tool for every change that one of these refactorings covers, also when the edit looks easy.
- Refactor for a reason: to make the next change easy, to make code testable, or to understand it.
- Refactor first, then change behavior, in separate commits, and take small steps.
- When the user asked only for a fix or a feature, make only the refactorings that it needs, and say which.

| You want to | Use |
| --- | --- |
| Say what something is | `rename`, `extract-variable`, `extract-constant` |
| Shorten a long function | `extract-method`, after `extract-iife` where it is refused |
| Test one part of a function | `extract-method`, then `make-method-static` if it needs no object |
| Put behavior where its data is | `make-method-static`, `move-static-member`, `convert-to-instance-method` |
| Remove duplication | `replace-duplicate-method`, `extract-constant` |
| Simplify a signature | `extract-object-from-arguments`, `replace-parameter-with-value` |
| Untangle conditions | `return-from-each-branch` |
| Specialize code for one case, then simplify it | `inline-function`, `unroll-loop` |
| Correct a comment, or remove one that says what the code says | `change-comment`, `remove-comment` |
| Remove a needless layer | `inline-function` |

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
| `change-comment --new-text TEXT` | range on the whole comment | Replaces a comment with another one; `--new-text -` reads it from stdin. All `//` comments on consecutive lines that start in the same column are one. |
| `remove-comment` | range on the whole comment | Deletes a comment, with the blank space that it leaves behind. |

## Locations

It is important to specify accurately the thing to be refactored: serious mistakes have been made by getting this wrong.
A wrong location can still succeed, preserving behavior while changing the wrong code.
Line and column numbers are easy to get wrong.
In `selectionPattern`, give a regex for the code you intend to change: the whole identifier or keyword for a cursor, or the whole selection for a range.
Write it from what you mean to change, not by reading back what is at your line and column, or it checks nothing.
To say which occurrence you mean, include the surrounding code and put a group around the target, as in `var (count) = 0;`.
Prefer to leave out the line and column: with a group around the target, the tool finds it, and refuses unless the regex matches exactly one place in the file.
If you do give the line and column, they point at the target, not at the surrounding code.
Use only one capturing group; write any others as `(?:…)`.
Escape regex characters such as `(`, `.` and `[`.
If the call is refused for a mismatch, correct the line and column or leave them out; do not loosen the regex to something like `.*`.

On the command line, always pass `--selection-pattern`:

```shell
riktig-ts rename --experimental --workspace tsconfig.json --file src/order.ts --selection-pattern 'const (total) =' --new-name sum
riktig-ts extract-iife --experimental --workspace tsconfig.json --file src/order.ts --selection-pattern 'const total = (price \* qty);'
```

The workspace is the set of files a `tsconfig.json` includes.
The pattern is a JavaScript regular expression with the `msu` flags.
Lines and columns, as `--at 12:5` or `--from 12:19 --to 12:30`, are 1-based; columns count Unicode scalar values, and `--to` is just after the selection.
`replace-duplicate-method` also takes `--keep-selection-pattern` for the function to keep.
Without `--apply` nothing is written, so check that the diff changes the code you meant.

## MCP

`riktig-ts mcp` serves the same refactorings as MCP tools, with `_` for `-`, such as `extract_method`.
The options are `newName` for `--new-name` and so on, in `options`, with `"experimental": true`.
`location` needs `file` and `selectionPattern`, and `apply: true` writes the files.

## Results

By default the command prints a diff and writes nothing; `--apply` writes the files, and `--json` prints the result as JSON.
`--commit-message` also prints a commit message for the change, or with `--json` adds it to the result as `commit`.
`--commit` applies the change and commits only the edited files with that message.
The exit code is 0 on success, 1 on a refusal, 2 on an error, and 3 when `--commit` applied the change but git made no commit.

A success can have warnings, on stderr or in `warnings`; tell the user about them.
`comment-lost` means that a comment was dropped; put it back where it belongs if it still says something true.
`tool-may-read-comment` means that a changed comment is one that a linter, a test runner or another tool reads; check that the tool still does what is wanted.
`visible-outside-workspace` means that code outside the workspace could be using a declaration that was renamed, removed, moved, or given another signature.

A refusal has a code, a message, usually a location, and sometimes a suggestion.
Change the selection or the code as it says, then retry.
`riktig-ts explain-refusal CODE`, or the MCP tool `explain_refusal`, says more about a code.
Do not make the same change by hand to get around a refusal without telling the user that it is not verified.

## Reporting an issue

Report an issue when the output changed behavior or did not compile, the tool crashed, or a refusal looks wrong or its suggested next step did not help.

1. Cut the case down to a minimal standalone repro, without the user's own code.
2. Run `riktig-ts doctor --workspace tsconfig.json` to check the environment, and `riktig-ts report-issue` and fill in the draft.
3. Show the person the complete text.
4. Only after they approve, file it with `gh issue create --repo RiktigRefactor/RiktigRefactor.TypeScript --title ... --body-file ...`.
   Otherwise give them the issue URL: <https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/issues/new/choose>.

## Commits

Commit refactorings separately from behavior changes, with the message in the result's `commit`: `subject`, `body` and `trailer`, separated by blank lines.
On the command line, `--commit` does that: it applies, then commits only the edited files.
It refuses with `uncommitted-changes` while a file that it would edit, or another source or build file, has changes that are not committed.
When git makes no commit, the change stays applied, with the warning `commit-failed` and exit code 3.
An MCP result always has `commit`, for you to commit with; `--commit-message` prints it on the command line without committing.
A result that relied on an `allow…` option, or warns that something may break, is not proven to preserve behavior: its message says `! r` and names the option or the warning, so keep it as it is.
With only the warning `visible-outside-workspace`, the message stays `. r` and names the warning.
Change Comment and Remove Comment have `c` instead of `r`, for a change of comments only.
