# Rename

Rename renames a symbol and every reference to it across the workspace, using the TypeScript language service to find the references.
Where a name is also an implicit key, it keeps the key: renaming `total` in `{ total }` gives `{ total: amount }`, in `const { total } = source` gives `const { total: amount } = source`, and in `export { total }` gives `export { amount as total }`.

After renaming, the tool type-checks the result and re-binds every identifier in the workspace, and refuses if any reference would bind to a different declaration.
It refuses when:

- the new name is not a valid identifier, or is a reserved word (allowed for members, as in `box.class`);
- the symbol is declared or referenced outside the workspace, such as in the standard library;
- the rename would introduce a compile error, or collide with an existing declaration;
- a name would be captured or un-shadowed, or a declaration would merge with another one of the same kind;
- the renamed member would override, or be overridden by, a member of a related class or interface;
- the new name of a variable, function, class or import is one that the module system or the compiler's emitted code uses, such as `module`, `Object` or a name that starts with `__`;
- the member's old or new name is one the runtime looks up by spelling, such as `toString`, `then`, or `next`;
- the symbol is a member or an exported name, and a member with the old or new name is accessed on a value of type `any` or `unknown`, or a file the rename edits calls `eval` directly;
- an object with the renamed member is used as another type that has an optional member of the old or new name, in the workspace or in a library: the value would get lost, or appear, without a compile error;
- a string equal to the member's old name is used where property names reach the runtime as text: the left side of `in`, a bracket access, a string literal type, or a computed key whose type includes the old name.

With `allowDynamicAccess` (`--allow-dynamic-access`), an access by name (the `any` or `unknown` access, the `eval` call, or the string) does not refuse: the rename proceeds, leaves those uses as they are, and warns at each one.

## Command

```shell
riktig-ts rename --experimental --workspace tsconfig.json --file src/order.ts --at 12:5 --new-name count
```

See [the command line](command-line.md) for the options every command accepts.
