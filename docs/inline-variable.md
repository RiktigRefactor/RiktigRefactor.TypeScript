# Inline Variable

Inline Variable replaces every use of a `const` with its initializer and deletes the declaration: `const sum = base + extra; return sum * 4;` becomes `return (base + extra) * 4;`.
The cursor goes on the variable's name, in its declaration or in a use.
Parentheses are added where the initializer would otherwise bind differently, such as a sum used as an operand of `*`, or a negative number before `**`.

```ts
// before
const id = next();
const shifted = id + 10;

// after
const shifted = next() + 10;
```

An initializer that is stable (a literal, a read of a variable nothing assigns, or primitive arithmetic on such reads) is copied into any number of uses.
A `var` that its declaration assigns is not stable, because it exists before the declaration runs.
A parameter is not stable when the function uses `arguments` for more than reading one member, because outside strict mode that can assign it.
Arithmetic is not stable when the workspace asserts somewhere that an object is a number, string or boolean (`{ valueOf() { … } } as unknown as number`), because it could run the object's code.
Any other initializer, such as a call, is inlined only when there is exactly one use, in the statement right after the declaration, and nothing evaluated before it in that statement could depend on it, so it still runs once and in the same order.

It refuses when:

- the variable is not a single-declarator `const` with an initializer and no type annotation (`let`, `var`, a parameter, a destructuring pattern), or it is ambient, or exported from a namespace;
- it is exported, and used in another file, or its module is used as a whole value or replaced by a mock;
- a use can't be replaced by a value: a shorthand property, an export specifier, or `typeof x` in a type;
- a use is the callee of a call, also in parentheses or a type assertion, where an inlined member would supply a `this` that the variable did not (`selection-is-reference`);
- the declaration is `using` or `await using`, whose value is disposed (`not-inlinable`);
- the variable is never used;
- a name in the initializer would mean something else at a use (for example, shadowed by a local);
- the initializer is not stable and has several uses, or its one use is not in the next statement (`initializer-not-stable`);
- the use might run zero or several times, such as in a conditional branch, after `&&`, `||` or `??`, in a loop condition, an optional chain, or a nested function (`not-evaluated-once`);
- something evaluated earlier in the use's statement is not provably independent of the initializer (`evaluation-order`);
- the initializer uses `this` or `arguments` and the use is in a different function;
- reading a name in the initializer might throw, because it has an ambient declaration or is a `let`, `const` or class of another scope that might not be initialized yet, and the first use is not evaluated first in the next statement, or is the operand of `typeof`.

An exported or imported name that might not be initialized yet is not stable, because compiled CommonJS code reads it as `undefined` instead of throwing.

An exported variable that no other file uses is inlined with the warning `visible-outside-workspace`, and leaves its `export { … }`.

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts inline-variable --experimental --workspace tsconfig.json --file src/order.ts --at 12:11
```

See [the command line](command-line.md) for the options every command accepts.
