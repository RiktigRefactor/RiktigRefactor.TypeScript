# Move to Module

Move to Module moves a top-level function (`--target src/pricing.ts`) to the end of another module, which exports it, and adds it to the function's file's existing import of that module.
It is a narrow version of the specification's [Move Static Member](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/refactorings/move-static-member.md).
Creating the target is not supported yet.

## Exported functions

The function's file goes on exporting an exported function, with `export { name };` (or `export { name as default };`) after the import, so no other file has to change.
Code outside the workspace could be relying on where it is declared, so the result has the warning `visible-outside-workspace`.

## Imports

The function's file must already import the target, so the move adds no import and no module starts or stops running.
It refuses when:

- the function's file has no import of the target;
- the function's file is in an import cycle, directly or through other modules, with code that runs while the modules load, which could call the function before the target has run;
- the import is `import type`, or the compiler would drop it because only types use its names (the function would make the target load);
- the import is a namespace import (`import * as pricing`), which cannot hold another name.

A side-effect import (`import "./pricing.js"`) becomes `import { name } from "./pricing.js"`, and a default import gains `, { name }`.

## What is refused

See [refusal-codes.md](../refusal-codes.md) for the codes.

- The cursor is not on the name of a top-level function declaration, or it is ambient, overloaded, or used in another file without being exported (`not-movable`).
- The target does not exist in the workspace or is the function's own file (`target-not-found`), or is not a module (`not-a-module`).
- The target already declares or can see the function's name (`conflicting-declaration`).
- The function's name is one that the module system or the compiler's emitted code uses in the target, such as `module` or an undeclared JSX factory (`runtime-protocol-name`).
- The function names anything but globals and its own declarations (`depends-on-module`), or a global it names would mean something else in the target (`binding-would-change`).
- The function is exported, its file is not an ES module of Node.js, and something could replace the export, such as `Object.defineProperty(module, "name", …)`, an assignment, or a use of the module as a whole value: CommonJS lets a module's own function be replaced, but not one that the module imports (`method-used-as-value`).
- A file calls `eval` directly (`direct-eval`).
- The result would not compile, or a name would mean something else (`would-introduce-errors`, `binding-would-change`).

It also refuses a function that loads a module by a relative path (`binding-would-change`), or reads `__filename`, `__dirname`, or `import.meta` (`caller-info-would-change`).
`--allow-caller-info-changes` lifts the latter, with a warning at each use.

## Command

```shell
riktig-ts move-to-module --experimental --workspace tsconfig.json --file src/foo.ts --at 12:10 --target src/pricing.ts
```

See [the command line](command-line.md) for the options every command accepts.
