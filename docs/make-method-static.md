# Make Method Static

Make Method Static turns an instance method into a static method of its class: the receiver becomes the first parameter (named after the class in camelCase, or `--receiver-name`), `this` in the method (including in arrow functions) becomes that parameter, and every call `recv.total(3)` becomes `Order.total(recv, 3)`.
It refuses when:

- a related class or interface (a base, a subclass, or any interface or object type) has a member with the method's name, also a class with an unknown base, such as one that a mixin returns, or the method is abstract, overrides another, or is called through `super`;
- code may use the name by its spelling: an access on a value of type `any` or `unknown`, or a string that reaches the runtime as a property name, such as the left side of `in` (`dynamic-access-possible`, `string-names-symbol`);
- the method is used other than by a plain call: a method reference, an optional call, a bracket access, or through `any`, `unknown`, or the class's `prototype`;
- a call's receiver can't be proved to be an instance of the class or a subclass: `this`, a `new` expression, or a `const` holding one.
  A null receiver fails at a different point after the change, and an object of another class with the same shape has other methods.
  Not proof: `this` in a method that is also used without calling it on an object, and `new` of a class with a constructor that returns a value, a decorator, or a base class that is not known;
- the name is one the runtime or a library looks up on objects, such as `toString`, `toJSON` or `then` (`runtime-protocol-name`);
- the receiver's name is one that the module system or the compiler's emitted code uses, such as `module` or an undeclared JSX factory (`runtime-protocol-name`); another `--receiver-name` avoids it;
- the body uses `super`, `this` as a type, or `arguments`;
- the class is generic, or the method has decorators or overload signatures;
- the class name doesn't name the class at a call site;
- `pass: "members"` is asked for; only passing the receiver is supported.

After the change it type-checks the result and re-binds every identifier, so a receiver name that would capture another name is refused.

## Command

```shell
riktig-ts make-method-static --experimental --workspace tsconfig.json --file src/order.ts --at 12:5 [--receiver-name order]
```

See [the command line](command-line.md) for the options every command accepts.
