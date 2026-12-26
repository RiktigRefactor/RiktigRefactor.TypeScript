# Extract Variable

Extract Variable assigns the selected expression to a new `const`, inserted just before the statement that contains it, and replaces the selection with the new name.

## Before

```ts
function totalCost(price: number, qty: number, shipping: number) {
    return price * qty + shipping;
}
```

## After

Selecting `price * qty`, name `subtotal`.

```ts
function totalCost(price: number, qty: number, shipping: number) {
    const subtotal = price * qty;
    return subtotal + shipping;
}
```

The new statement runs before everything else in the statement, so the tool must prove the expression is still evaluated exactly once, in an order nothing can observe.
It refuses when:

- the new name is one that the module system or the compiler's emitted code uses, such as `module` or `__dirname` (`runtime-protocol-name`);
- the expression might run zero or several times: the right operand of `&&`, `||`, `??` or their assignment forms, a branch of a conditional expression, a loop condition or `for` update, an `else if` condition, a `case` selector, a nested function or arrow body, a default parameter value, a field initializer, an optional chain, or an unbraced statement body (`not-evaluated-once`);
- something evaluated earlier in the statement is not provably unaffected by it: an earlier call, argument, array element, property value, receiver, the method looked up for a call, or the target of a compound assignment, unless that part is stable (a literal, or a read of a `const` or of a variable nothing assigns) or the selection itself is stable (`evaluation-order`);
- the selection is not exactly one expression, or is a name, a type, a partial binary expression, or `typeof name`, also with the name in parentheses or a type assertion (`invalid-selection`);
- the selection is a reference rather than a value: an assignment or `++` target, a `delete` operand, or the callee of a call, also in parentheses or a type assertion, which would lose `this` (`selection-is-reference`);
- the new name is a keyword or not an identifier (`invalid-identifier`);
- the new name is already declared, or visible, where the variable goes, including globals, built-ins and types that it would shadow (`conflicting-declaration`);
- the file calls `eval` directly (`direct-eval`);
- the variable would have a different type than the expression has in context, as for a contextually typed object literal, lambda, or array literal (`type-would-change`, or `would-introduce-errors` when the result does not compile).

After the change it type-checks the result and re-binds every identifier.
Comments and line breaks inside the selection move with it.
`additionalOccurrences`, `allowFewerEvaluations` and `allowCallerInfoChanges` are not supported.

## Command

```shell
riktig-ts extract-variable --experimental --workspace tsconfig.json --file src/order.ts --from 12:12 --to 12:24 --new-name subtotal
```

See [the command line](command-line.md) for the options every command accepts.
