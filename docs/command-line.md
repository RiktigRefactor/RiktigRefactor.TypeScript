# Command line

Install it with npm; it needs Node.js 22 or later:

```shell
npm install -g riktig-ts
```

To run it from a clone instead, build it with `./build-and-test` and run `node dist/src/cli.js` in place of `riktig-ts`.

`riktig-ts --help` prints the usage.
`riktig-ts install` prints instructions for an AI agent to install a `riktig-ts` skill that runs `riktig-ts skill`.
`riktig-ts skill` prints the instructions for AI agents.
`riktig-ts mcp` runs an [MCP server](../README.md#mcp-server) on stdin and stdout.
`riktig-ts explain-refusal CODE [--json]` says what a refusal or warning code means, and what to do about it.
`riktig-ts report-issue` prints a draft issue to fill in and file; it sends nothing.
`riktig-ts doctor [--workspace tsconfig.json] [--json]` reports whether the tool can refactor in a workspace, and changes nothing.
It reports the tool, a newer npm version (it waits for the registry, and reports an error instead of staying silent), whether the workspace loads, the refactorings, git, and, under Claude Code (`CLAUDECODE=1`), whether the `riktig-ts` skill is installed.
It exits with 2 when the workspace does not load, and with 0 otherwise.

The commands are `rename`, `extract-iife`, `extract-method`, `make-method-static`, `move-static-member`, `extract-variable`, `extract-constant`, `inline-variable` and `remove-unused-import`, `replace-parameter-with-value`, `return-from-each-branch`, `unroll-loop`, `move-to-module-level`, `remove-dead-assignment` `introduce-guard-clause`, `inline-function`, `move-to-module`, `convert-to-instance-method`, `extract-object-from-arguments`, `replace-duplicate-method`, `change-comment` and `remove-comment`; each refactoring's page shows an example.
The workspace is the set of files a `tsconfig.json` includes.

Positions are 1-based, and columns count Unicode scalar values.
A cursor is `--at LINE:COLUMN`; a range is `--from` and `--to`, or `--range LINE:COLUMN-LINE:COLUMN`, where the end is just after the selection.

`--selection-pattern REGEX` checks the position: the JavaScript regular expression (flags `msu`) must match the whole selection, or the identifier or keyword at the cursor.
With one capturing group, the group is what is acted on, and the rest must surround it.
Without a position, a pattern with a group finds the place, and must match exactly once.
`--keep-selection-pattern` does the same for `--keep-at`.
See [checking the location](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/request-and-result-protocol.md#checking-the-location).

- `--experimental` is needed by every refactoring, because they are all experimental; without it the command refuses with `experimental-refactoring`.
- `--apply` writes the changes to disk.
- `--json` prints the result using the shared protocol, without the diff.
- `--commit-message` prints a generated [commit message](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/commit-message-generation.md) after the diff; with `--json`, it adds `commit` to the result, which is otherwise left out.
  A result that relied on an `allow…` option, or warns that something may break, has `! r` instead of `. r`, and the body names the option or the warning instead of saying "Behavior-preserving".
  With only the warning `visible-outside-workspace`, it stays `. r`, and the body names the warning after the usual line.
  A change of comments only has `c` instead of `r`, also with the warning `tool-may-read-comment`, which the body names too.
- `--commit` implies `--apply`, then commits with that message; see [committing](#committing).

The exit code is 0 on success, 1 when the refactoring is refused, and 2 on an error such as an unknown file.
It is 3 only when `--commit` applied the change but git made no commit.
Each refusal has a code, listed in [refusal codes](../refusal-codes.md); see also [refusals and limitations](limitations.md).

## Committing

`--commit` stages and commits only the files that the refactoring edited, as the [specification](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/commit-message-generation.md#committing) says.
Other changes stay as they were, staged or not.
It never amends, never pushes, and never skips hooks.

Before it writes anything, it refuses:

- with `not-a-git-repository`, when the workspace is not in a git work tree, or git can't be run;
- with `uncommitted-changes`, when a file that it would edit has staged or unstaged changes, is not tracked (also in a submodule of the workspace's repository), or git is told to overlook its changes (`assume-unchanged`, `skip-worktree`);
- with `uncommitted-changes`, when another file of the repository that the check may have relied on is changed, untracked or deleted: a TypeScript or JavaScript file, a `package.json` or `tsconfig` file, a file that a `tsconfig` extends, or any file that the workspace loads.
  Files that git ignores don't count;
- with `uncommitted-changes`, when a merge or cherry-pick is in progress, or files have merge conflicts.

It commits on a detached HEAD, and in a rebase that stopped with nothing left to commit, as git does.
A workspace in a submodule or a linked worktree is committed there.

When git does not make the commit, for example because a hook rejects it or git has no user name, the change stays applied and staged.
The result is a success with the warning `commit-failed`, which holds git's output, and the exit code is 3.
Hooks run as usual, so what a hook itself stages is in the commit too.
