# Remove Dead Assignment

Remove Dead Assignment deletes a `let x = value;` declaration, or an `x = value;` statement, when nothing ever reads the variable and evaluating the value can have no effect.
The cursor goes on the variable's name in the declaration, or on the target of the assignment statement.

## Before

```ts
function run(input: number) {
    let doubled = input * 2;
    return input;
}
```

## After

```ts
function run(input: number) {
    return input;
}
```

The variable must be a local of a function, and every other reference to it must be a plain `x = ...;` statement in that same function (not in a nested function).
So `let x; x = 1; x = 2;` can have either assignment removed, but a declaration with an initializer can only go when there are no other references.
The value must be effect-free: literals, reads of variables nothing assigns, primitive arithmetic on those, and array or object literals of such values.
A call, a property read (it might run a getter), a spread, or a computed key could do something, so those are kept.

It refuses when:

- the cursor is not on such a variable, the variable is not a local (a parameter, a top-level or exported variable), the declaration has no value or several declarators, or the statement is not directly in a block, function body or case clause (`not-a-dead-assignment`);
- the variable is read, updated by `+=` or `++`, assigned inside a nested function, or assigned elsewhere while the cursor is on its declaration (`binding-is-used`);
- the value might have an effect, throw, or depend on state (`value-has-effects`);
- the declaration is `using` or `await using`, whose value is disposed (`value-has-effects`);
- the file calls `eval` directly, which can read variables by name (`direct-eval`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts remove-dead-assignment --experimental --workspace tsconfig.json --file src/foo.ts --at 12:5
```

See [the command line](command-line.md) for the options every command accepts.
