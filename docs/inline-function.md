# Inline Function

Inline Function replaces one call of a function with the function's body.
The cursor goes on the name of the call.
Each argument becomes a `const` named after its parameter (keeping the parameter's type annotation), the body's statements follow, and the call is replaced by the returned expression, in parentheses unless it is a simple expression.
The definition and every other call stay as they are.

## Before

```ts
function describe(price: number, count: number): string {
    const subtotal = price * count;
    return "total " + subtotal;
}

function run(): string {
    return describe(5, 3);
}
```

## After

```ts
function describe(price: number, count: number): string {
    const subtotal = price * count;
    return "total " + subtotal;
}

function run(): string {
    const price: number = 5;
    const count: number = 3;
    const subtotal = price * count;
    return ("total " + subtotal);
}
```

The function must be a function declaration in the same file, with plain required parameters, and a body of `const`, `let`, and expression statements followed by one final `return` of a value.
The new statements go right before the call's statement, so the call must be evaluated exactly once there: it can be the whole value of a `return`, an expression statement, or an initializer, the first operand of an operator, the condition of an `if` (not `else if`), the discriminant of a `switch`, or the iterable of a `for...of`.
Anything evaluated earlier in the statement must be provably independent of the call (see [Inline Variable](inline-variable.md) for what counts as stable).

It refuses when:

- the callee is not a plain call of a function declaration with a body, or the function is declared in another file, has overloads, is `async` or a generator, or is generic (`not-inlinable`);
- a parameter is optional, has a default, is a rest parameter or is destructured, or the call spreads an argument or passes a different number of arguments than there are parameters (`not-inlinable`);
- the body has a statement other than `const`, `let`, and expression statements before its final `return` of a value, an early `return`, a destructured local, a `var`, `await` or `yield` (`not-inlinable`);
- the body creates a function or class, uses `this`, `super`, `new.target` or `arguments`, or calls the function itself (`not-inlinable`);
- the body starts with a directive such as `"use strict"` (`not-inlinable`);
- a parameter or local of the body is already declared where the call is, including when the argument is the caller's own variable of that name (`conflicting-declaration`);
- a parameter or local of the function has a name that is one that the module system or the compiler's emitted code uses, such as `module` or an undeclared JSX factory (`runtime-protocol-name`);
- a name the body uses from outside would mean something else at the call (`binding-would-change`);
- the call might run zero or several times, such as after `&&`, `||` or `??`, in a conditional's branch, a loop condition, an `else if`, an arrow function's expression body, or an optional chain (`not-evaluated-once`);
- something evaluated before the call in its statement is not provably independent of it (`evaluation-order`);
- the body has a `using` declaration, which the caller's block would dispose later (`not-inlinable`);
- the body, or the file, calls `eval` directly (`direct-eval`).

The options `inlineAll` and `newLocalNames` of the specification are not supported: only the call at the cursor is inlined, and a name that is taken is a refusal.
After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts inline-function --experimental --workspace tsconfig.json --file src/order.ts --at 12:12
```

See [the command line](command-line.md) for the options every command accepts.
