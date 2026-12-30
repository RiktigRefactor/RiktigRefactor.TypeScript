# Updating dependencies

Dependabot updates the npm packages, the .NET tools, the .NET SDK in `global.json` and the GitHub Actions.
These need updating by hand:

- Node.js: `.mise.toml` says which version is wanted, and `mise lock --bump` moves `mise.lock` to the newest of it.
  Node.js stays on 22, the oldest version that `engines` in `package.json` allows.
- npm in `.github/workflows/publish.yml`: the major version is named there.
- pnpm in `perf/config.json`: it installs one of the benchmark projects, which is pinned to a commit, so change the two together.
- TypeScript stays on the 6.x line: TypeScript 7 is the native port, and its npm package does not provide the compiler API (language service and type checker) that this tool is built on.
  TypeScript 7.1 has a different API, under `typescript/sync` and `typescript/async`; using it means porting the tool, and `typescript-eslint` does not accept TypeScript 7 yet.
  Dependabot is told to ignore major TypeScript updates.
