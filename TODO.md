# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Extract IIFE and Extract Method check that `arguments` does not alias a parameter only for a selection that returns.
  Outside strict mode, any selection that uses a parameter can go stale the same way: `const all = arguments; /*[*/all[0] = 9; log(value);/*]*/`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
