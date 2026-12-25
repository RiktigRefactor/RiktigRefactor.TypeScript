# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
- Prerelease versions: change `-main.N` to `-ci.N` right after a version bump, not before (`-ci.9` sorts before `-main.8`).
- Extract Method refuses with `type-would-change` where only the order of a union's members differs between the two programs.
  With `"lib": ["es2023"]` and without `skipLibCheck`, extracting `form + "!"` from `export function describe(form: "one" | "value") { return form + "!"; }` is refused, as `form` would be `"value" | "one"`.
- Several locations: Extract Constant and Extract Variable do not take `additionalOccurrences` (`--also`, `--also-selection-pattern`).
- Batch mode, and with it the MCP `batch` tool.
- `workspaceRoot` in a result uses `/` on Windows; the protocol asks for the OS's native form.
- JavaScript that belongs to the repo but that no tsconfig lists: its uses are missed, with only the warning `visible-outside-workspace`.
- Replace Parameter with Value refuses when another project of the repository has the function but never calls it.
- A project that uses the built output of the changed one, through `references` or a workspace package, is refused; map the output to its source, as the editor does.
- Exported declarations: Convert to Instance Method refuses calls through `import * as` and re-exports by name, and Inline Variable refuses a variable that another file imports; rewrite those uses too.
