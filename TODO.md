# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
- Prerelease versions: change `-main.N` to `-ci.N` right after a version bump, not before (`-ci.9` sorts before `-main.8`).
- Commit messages: a result that relied on an `allow…` option still says `. r` and "Behavior-preserving"; the spec asks for `! r` and the options in the body.
- Extract Variable, Extract Constant, Extract Object from Arguments and Move to Module Level (`isReservedOrInvalidName`) refuse a valid new name with a letter outside ASCII, such as `größe` (`invalid-identifier`); use `isValidIdentifierText`, as Rename does.
- Several locations: Extract Constant and Extract Variable do not take `additionalOccurrences` (`--also`, `--also-selection-pattern`).
- Batch mode, and with it the MCP `batch` tool.
- `workspaceRoot` in a result uses `/` on Windows; the protocol asks for the OS's native form.
- Rename, moves and changed signatures: search the files that belong to the repo but not to the given tsconfig, such as tests with a tsconfig of their own and JavaScript that nothing lists; now their uses are missed, with only the warning `visible-outside-workspace`.
