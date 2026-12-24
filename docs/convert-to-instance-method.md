# Convert to Instance Method

Convert to Instance Method turns a top-level function into a method at the end of the class its first parameter is typed as: the receiver parameter is removed, it is written as `this` in the body (including in arrow functions), and every call `total(order, 3)` becomes `order.total(3)`.
It is the inverse of [Make Method Static](make-method-static.md).
It refuses when:

- the function is not a top-level, non-exported function declaration with a body, or the receiver is not the first parameter, or its type is not a top-level class declared in the same file;
- the body uses `this`, `super`, `new.target` or `arguments`, assigns the receiver, or uses the receiver inside a nested function or class, where `this` would mean something else;
- the class is generic, or the function is generic;
- something named like the function is declared or accessed as a member anywhere in the workspace, which the new method might clash or be confused with;
- the function is used other than by a plain call, such as passed as a value, or a call spreads its arguments;
- a call's receiver can't be proved to be an instance of the class or a subclass: `this`, a `new` expression, or a `const` holding one.
  A null receiver fails at a different point after the change, and an object of another class with the same shape has other methods.
  Not proof: `this` in a method that is also used without calling it on an object, and `new` of a class with a constructor that returns a value, a decorator, or a base class that is not known;
- the name is one the runtime or a library looks up on objects, such as `toString`, `toJSON` or `then` (`runtime-protocol-name`);
- the file calls `eval` directly;
- a comment on the receiver parameter, the function, or inside a call's receiver and first arguments would be deleted.

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts convert-to-instance-method --experimental --workspace tsconfig.json --file src/order.ts --at 12:10 --receiver order
```

The position is on the function's name, in its declaration or at a call.
See [the command line](command-line.md) for the options every command accepts.
