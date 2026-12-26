# Return from Each Branch

Return from Each Branch turns an `if`/`else if`/`else` chain whose branches each end by assigning one local variable, followed by `return name;`, into a chain whose branches return the values directly.
The cursor goes on the variable in the `return`, or on the target of the last assignment of a branch.

## Before

```ts
let result = "";
if (tie) {
    result = tieScore();
} else if (endgame) {
    result = endgameScore();
} else {
    result = runningScore(result);
}
return result;
```

## After

```ts
let result = "";
if (tie) {
    return tieScore();
} else if (endgame) {
    return endgameScore();
} else {
    return runningScore(result);
}
```

Other assignments to the variable stay, including earlier ones that a branch still reads.
The value's text is kept as it is, including line breaks.
A `yield` value is parenthesized: `answer = yield 1;` becomes `return (yield 1);`.

It refuses when:

- the cursor is not on a variable of a `return`, or of an assignment ending a branch, or the shape is wrong (`not-a-branch-assignment`): the `if` has no `else`, a branch does not end with a plain `name = value;` (a compound assignment, another statement, a parenthesized target), an `else` holds a nested `if`, or the statement right after the `if` is not exactly `return name;`;
- the variable is not a local variable or parameter of the function containing the `if`, a nested function uses it, the function uses `arguments` other than for its length, or the `if` is inside a `try` with a `finally` or a `with` statement (`variable-may-be-observed`);

It also refuses when a branch, or the block that holds the `if`, has a `using` declaration (`not-a-branch-assignment`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts return-from-each-branch --experimental --workspace tsconfig.json --file src/score.ts --at 12:12
```

See [the command line](command-line.md) for the options every command accepts.
