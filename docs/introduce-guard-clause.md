# Introduce Guard Clause

Introduce Guard Clause replaces a nested conditional with an early exit, so the main path is no longer indented.
The cursor goes on the `if` header (or on its `else` keyword).
The specification has no page for this refactoring yet.

## The forms

### A last `if`

An `if` without `else` that is the last statement of a function body or loop body is inverted and leaves early:

#### Before

```ts
for (const order of orders) {
    if (order.paid) {
        ship(order);
    }
}
```

#### After

```ts
for (const order of orders) {
    if (!order.paid) {
        continue;
    }
    ship(order);
}
```

In a function body (function, method, arrow function with a block body) the guard is `return;`.
A leading `!` on the condition is removed instead of doubled.
A simple condition (a name, call, member access, or parenthesized expression) gets a plain `!`; any other condition, including a comparison, becomes `!(...)`.
Comparisons are not flipped, since `!(n < 1)` need not equal `n >= 1` when `n` is `NaN`.
The statements of the old block are dedented by one level.

### An `else` after a jump

When the `if` branch ends with `return`, `throw`, `break`, or `continue`, the `else` is removed and its statements follow the `if`, dedented.
An `else if` becomes a plain `if`:

#### Before

```ts
if (n < 0) {
    return "negative";
} else if (n === 0) {
    return "zero";
} else {
    return "positive";
}
```

#### After

```ts
if (n < 0) {
    return "negative";
}
if (n === 0) {
    return "zero";
} else {
    return "positive";
}
```

## What it refuses

See [refusal-codes.md](../refusal-codes.md) for the codes.
It refuses when:

- no form applies (`no-guard-form`): the cursor is not on an `if`, the `if` is not directly in a block (for example in a `case` clause), an `if` without `else` is not the last statement of a function or loop body (including when it ends a `try` or a nested block), its block is empty or not a block, or its branch has an `else` but does not end with a jump;
- a comment would be deleted (`comment-would-be-lost`): one in the condition, next to the braces of the block or of the `else`, or between the block and `else`.

Moving statements out of a block changes their scope.
It also refuses when a block that statements would move into or out of has a `using` declaration, which would then be disposed at another time.

After the change it type-checks the result and re-binds every identifier, and refuses with `would-introduce-errors` when, for example, a `const` moved out of an `else` block clashes with a later declaration of the same name, or a `let` clashes with a parameter.

## Command

```shell
riktig-ts introduce-guard-clause --experimental --workspace tsconfig.json --file src/order.ts --at 12:5
```

See [the command line](command-line.md) for the options every command accepts.
