# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
