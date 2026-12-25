# Library

```ts
import { extractIife, rename, Workspace } from "riktig-ts";

const workspace = Workspace.fromTsconfig("tsconfig.json");
const renamed = rename(workspace, { file: "src/order.ts", position: { line: 12, column: 5 }, newName: "count", experimental: true });
const extracted = extractIife(workspace, { file: "src/order.ts", start: { line: 12, column: 19 }, end: { line: 12, column: 30 }, experimental: true });
```

Every refactoring is experimental, so a request without `experimental: true` is refused with `experimental-refactoring`.
`runRequest` takes a request of the [protocol](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/request-and-result-protocol.md#request), with `selectionPattern`, as the command line and the MCP server do:

```ts
import { runRequest } from "riktig-ts";

const { result } = runRequest({
    refactoring: "rename",
    workspace: "tsconfig.json",
    location: { file: "src/order.ts", selectionPattern: "const (total) =" },
    options: { newName: "sum", experimental: true },
});
```

It writes nothing.

The `commit` of a result that relied on an `allow…` option, or warns that something may break, has `! r`, and names the option or the warning.
With only the warning `visible-outside-workspace`, it stays `. r`, and names the warning.
To find out about an option, the refactoring runs again without the option.
The result follows the [protocol](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/request-and-result-protocol.md): edits with 1-based lines and columns, or a refusal with a reason code.
