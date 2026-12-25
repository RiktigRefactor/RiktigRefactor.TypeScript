# RiktigRefactor for TypeScript

Behavior-preserving refactorings for TypeScript, built for AI agents: `riktig-ts` refuses when it cannot prove that a change is safe.

Every refactoring is still experimental and may change the behavior of your program.

It needs Node.js 22 or later.

```shell
npm install -g riktig-ts
riktig-ts install
riktig-ts rename --experimental --workspace tsconfig.json --file src/order.ts --at 12:5 --new-name count
```

`riktig-ts install` prints instructions to give your AI agent.

See the [main README](https://github.com/RiktigRefactor/RiktigRefactor.TypeScript#readme) for details.
