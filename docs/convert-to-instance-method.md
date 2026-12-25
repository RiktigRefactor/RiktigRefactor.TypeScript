# Convert to Instance Method

Convert to Instance Method turns a top-level function into a method at the end of the class its first parameter is typed as: the receiver parameter is removed, it is written as `this` in the body (including in arrow functions), and every call `total(order, 3)` becomes `order.total(3)`.
It is the inverse of [Make Method Static](make-method-static.md).

## Exported functions

An exported function is converted with the warning `visible-outside-workspace`, because code outside the workspace could be calling it.
In the workspace, calls in other files become method calls too, also through `export *` barrels and renaming imports, and the imports of the function and its `export { … }` go.
An import that is left empty becomes `import "…";`, so the module is still loaded.

## What is refused

It refuses when:

- another module re-exports the function by name, or its module is used as a whole value, such as `Object.keys(module)` or `import().then(…)` (`method-used-as-value`), or the name is accessed on a value of type `any` or `unknown`;
- a test replaces the file by a mock (`module-is-mocked`), which could lack the new method, and would no longer replace the function;
- the function is called as `module.name(…)` (`conflicting-declaration`);
- an import of the function would be left with names used only as types, so the module would no longer be loaded (`import-would-change-load-order`);
- the function is not a top-level function declaration with a body, or the receiver is not the first parameter, or its type is not a top-level class declared in the same file;
- the body uses `this`, `super`, `new.target` or `arguments`, assigns the receiver, or uses the receiver inside a nested function or class, where `this` would mean something else;
- the class is generic, or the function is generic;
- something named like the function is declared or accessed as a member anywhere in the workspace, which the new method might clash or be confused with;
- the function is used other than by a plain call, such as passed as a value, or a call spreads its arguments;
- a call's receiver can't be proved to be an instance of the class or a subclass: `this`, a `new` expression, or a `const` holding one.
  A null receiver fails at a different point after the change, and an object of another class with the same shape has other methods.
  Not proof: `this` in a method that is also used without calling it on an object, and `new` of a class with a constructor that returns a value, a decorator, or a base class that is not known;
- the name is one the runtime or a library looks up on objects, such as `toString`, `toJSON` or `then` (`runtime-protocol-name`);
- the file calls `eval` directly;

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts convert-to-instance-method --experimental --workspace tsconfig.json --file src/order.ts --at 12:10 --receiver order
```

The position is on the function's name, in its declaration or at a call.
See [the command line](command-line.md) for the options every command accepts.
