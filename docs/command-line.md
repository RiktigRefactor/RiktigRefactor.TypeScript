# Command line

Install it with npm; it needs Node.js 22 or later:

```shell
npm install -g riktig-ts
```

To run it from a clone instead, build it with `./build-and-test` and run `node dist/src/cli.js` in place of `riktig-ts`.

`riktig-ts --help` prints the usage.
`riktig-ts install` prints instructions for an AI agent to install a `riktig-ts` skill that runs `riktig-ts skill`.
`riktig-ts skill` prints the instructions for AI agents.
`riktig-ts report-issue` prints a draft issue to fill in and file; it sends nothing.
`riktig-ts doctor [--workspace tsconfig.json] [--json]` reports whether the tool can refactor in a workspace, and changes nothing.
It reports the tool, a newer npm version (it waits for the registry, and reports an error instead of staying silent), whether the workspace loads, the refactorings, git, and, under Claude Code (`CLAUDECODE=1`), whether the `riktig-ts` skill is installed.
It exits with 2 when the workspace does not load, and with 0 otherwise.

The commands are `rename`, `extract-iife`, `extract-method`, `make-method-static`, `move-static-member`, `extract-variable`, `extract-constant`, `inline-variable` and `remove-unused-import`, `replace-parameter-with-value`, `return-from-each-branch`, `unroll-loop`, `move-to-module-level`, `remove-dead-assignment` `introduce-guard-clause`, `inline-function`, `move-to-module`, `convert-to-instance-method`, `extract-object-from-arguments` and `replace-duplicate-method`; each refactoring's page shows an example.
The workspace is the set of files a `tsconfig.json` includes.

Positions are 1-based, and columns count Unicode scalar values.

- `--experimental` is needed by every refactoring, because they are all experimental; without it the command refuses with `experimental-refactoring`.
- `--apply` writes the changes to disk.
- `--json` prints the result using the shared protocol, without the diff.

The exit code is 0 on success, 1 when the refactoring is refused, and 2 on an error such as an unknown file.
Each refusal has a code, listed in [refusal codes](../refusal-codes.md); see also [refusals and limitations](limitations.md).
