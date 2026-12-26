# Extract Constant

Extract Constant moves one literal to a new module-level `const` and writes the constant's name in its place.
The selection is a range covering exactly one number (optionally with a minus sign), string, template literal without substitutions, boolean, or `null`.
The constant goes after the directive prologue and the imports, before the first other statement, so it is initialized before any other statement of the module runs.
Only a function declaration can be called earlier, by another module of an import cycle, and such a selection is refused.

## Before

```ts
function clamp(value: number) {
    return Math.min(value, /*[*/100/*]*/);
}
```

## After

```ts
const LIMIT = 100;

function clamp(value: number) {
    return Math.min(value, LIMIT);
}
```

It refuses (see [refusal codes](../refusal-codes.md)) when:

- the selection is not exactly one such literal; object and array literals are refused because every use would share one mutable object (`not-a-literal`);
- the file is a script, so the constant would become a global (`not-a-module`);
- the name is not a valid identifier (`invalid-identifier`) or is already declared where the constant would be visible: a local, a parameter, a module-level declaration, or a global (`conflicting-declaration`);
- the name is one that the module system or the compiler's emitted code uses, such as `module` or `__dirname` (`runtime-protocol-name`);
- the literal is where a name would not mean the same: a directive, a property name, an enum initializer, a type, a decorator, a module specifier, a case label, a bracket access key, or a template (`literal-position`);
- the literal is in a top-level function declaration and the file is in an import cycle with code that runs while the modules load, which could call the function before the constant is initialized (`initialization-order`);
- the file calls `eval` directly (`direct-eval`).

After the change it type-checks the result and re-binds every identifier.
That check is the last line of defense for cases the earlier checks miss, such as `typeof x === "string"`, which narrows only against a literal, and a name already bound by an import.

## Limitations

- `additionalOccurrences` is not supported: only the selected literal is replaced, and other equal literals stay as they are.
- Only primitive literals are extracted; the spec's accepted mutable literals (arrays and objects that are only read) are refused.
- Literals that are part of a larger constant expression (`60 * 60`) are refused.
- The constant is always module-level and not exported.

## Command

```shell
riktig-ts extract-constant --experimental --workspace tsconfig.json --file src/clamp.ts --range 2:30-2:33 --new-name LIMIT
```

See [the command line](command-line.md) for the options every command accepts.
