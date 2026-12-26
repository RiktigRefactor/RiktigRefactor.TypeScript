# Extract Non-capturing Lambda / IIFE

Extract Non-capturing Lambda / IIFE wraps a selected expression, or whole statements of one block, in an immediately-invoked arrow function:

## Before

```ts
const total = price * qty;
```

## After

```ts
const total = ((price: number, qty: number): number => price * qty)(price, qty);
```

Local variables of enclosing functions become parameters, annotated with the type the selection sees (narrowed where every use agrees), so the arrow function captures no local; module-level names are used directly.
An arrow function takes `this` from the enclosing function, so `this` is used directly too.
Statements that assign variables declared before them return those in an object that is assigned back at the call site (`({ a, b } = …)`); object destructuring, unlike array destructuring, doesn't run the iterator protocol.
Statement lines are indented one more level, except lines inside a string or template literal.
Where a line would start with `(` after a line without a semicolon, or the next line could continue a call that ends a statement without one, the tool adds `;`.

## A selection that returns

A selection that contains a `return` of the enclosing function is accepted when it is the last statements directly in the function's body, as the [specification](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/refactorings/extract-iife.md#a-selection-that-returns) describes:

### Before

```ts
function shipping(weight: number): number {
    if (weight > 20) return 15;
    return 5;
}
```

### After

```ts
function shipping(weight: number): number {
    return ((weight: number): number => {
        if (weight > 20) return 15;
        return 5;
    })(weight);
}
```

The call is `return …`, also in a `void` function, which can give a value at run time.
In a constructor, a setter and an async generator it is a bare call, and a `return` with a value in the selection is refused there.
A path that falls through gives `undefined`, as before.
No variable is copied back, because nothing in the function runs after the call.

The new function has the enclosing function's declared return type, or the type the compiler inferred, a type predicate included.
In an `async` function it is `T | PromiseLike<T>`, and the new function is not `async`; in a generator it is the type of the generator's result, and the new function is not a generator.
The tool refuses when the enclosing function's signature would not stay as it was (the order of a union's members aside), or a moved expression would get another type.

## Refusals

It refuses when it can't prove that wrapping keeps behavior, for example when:

- the selection contains `return` and is not the last statements of the function's body;
- the selection contains `yield`, `await`, or a `break` or `continue` whose target is outside it;
- the selection assigns a parameter of a function that uses `arguments` other than for its length, or reads a parameter while `arguments` is used for more than reading one member: outside strict mode `arguments` aliases the parameters;
- the statements start with a string literal, which is a directive such as `"use strict"` at the start of a function;
- it uses `arguments`, `super`, or `new.target`;
- the expression is used as a reference: assigned to, deleted, called as a method (which would lose its `this`), part of an optional chain, or a name that `typeof` reads, also in parentheses or a type assertion;
- the expression is a JSX child or attribute value, where a call would be text or need braces;
- the expression assigns a variable that would become a parameter;
- a variable crossing the boundary is assigned somewhere, also by a `var` declaration that repeats it or that runs after the selection or in a loop, and also used by a closure, so a copy could go stale;
- a `let` or `const` crossing the boundary might be read before it is initialized, so passing it would throw earlier;
- inside a `try`, the statements assign a variable declared outside it, which an exception would lose;
- the statements declare a `var` or a function (hoisted to the enclosing function), or a `let`, `const`, or class that is used after them;
- a type it must write out can't be written, such as an anonymous class or `typeof` of a name the parameters shadow;
- the file calls `eval` directly.

After extracting, it type-checks the result, checks that the call has the type the expression had (a literal keeps its literal type only where a `const` or a contextual type kept it), and checks that every variable binds as before, with the selection's uses of locals now bound to the new parameters.

## Command

```shell
riktig-ts extract-iife --experimental --workspace tsconfig.json --file src/order.ts --from 12:19 --to 12:30
```

See [the command line](command-line.md) for the options every command accepts.
