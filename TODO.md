# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
- Prerelease versions: change `-main.N` to `-ci.N` right after a version bump, not before (`-ci.9` sorts before `-main.8`).
- Several locations: Extract Constant and Extract Variable do not take `additionalOccurrences` (`--also`), and the command line has no selection patterns, so no `--keep-selection-pattern` or `--also-selection-pattern`.
- Implement the MCP server, `explain-refusal`, and `llms.txt`.
