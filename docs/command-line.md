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

The commands are `rename`, `extract-iife`, `extract-method`, `make-method-static`, `move-static-member`, `extract-variable`, `extract-constant`, `inline-variable` and `remove-unused-import`, `replace-parameter-with-value`, `return-from-each-branch`, `unroll-loop`, `move-to-module-level`, `remove-dead-assignment` `introduce-guard-clause`, `inline-function`, `move-to-module`, `convert-to-instance-method`, `extract-object-from-arguments` and `replace-duplicate-method`; each refactoring's page shows an example.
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

The exit code is 0 on success, 1 when the refactoring is refused, and 2 on an error such as an unknown file.
Each refusal has a code, listed in [refusal codes](../refusal-codes.md); see also [refusals and limitations](limitations.md).
