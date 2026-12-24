# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
- Prerelease versions: change `-main.N` to `-ci.N` right after a version bump, not before (`-ci.9` sorts before `-main.8`).
- Found by reading the code; reproduce each, then fix it:
  - Extract Method: `\btypeof\s+name\b` in `extractionAnalysis.ts` can miss a parameter whose name ends in a letter outside ASCII, such as `é`.
  - Move to Module Level does not call `isUsedByEmittedCode`, so in unchecked JSX with an undeclared factory, the moved function could capture the factory's name.
  - Extract Variable's check that the type stays the same looks at the first variable in the file with the new name, which may be another one.
- Several locations: Extract Constant and Extract Variable do not take `additionalOccurrences` (`--also`, `--also-selection-pattern`).
- Batch mode, and with it the MCP `batch` tool.
- `workspaceRoot` in a result uses `/` on Windows; the protocol asks for the OS's native form.
- Rename, moves and changed signatures: search the files that belong to the repo but not to the given tsconfig, such as tests with a tsconfig of their own and JavaScript that nothing lists; now their uses are missed, with only the warning `visible-outside-workspace`.
