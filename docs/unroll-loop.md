# Unroll Loop

Unroll Loop replaces a `for` loop that runs a small, known number of times with one block per iteration.
Each block declares the loop variable with that iteration's value, then repeats the body, so a closure created in an iteration still captures its own binding.
It only unrolls: code that the known values make constant (an `if (i === 1)`) stays as it is.

```ts
// before
for (const player of [1, 2]) {
    scores.push(player * 10);
}

// after
{
    const player: number = 1;
    scores.push(player * 10);
}
{
    const player: number = 2;
    scores.push(player * 10);
}
```

The cursor goes on the loop header, for example on the `for` keyword.
Two kinds of loop are unrolled, for 1 to 10 iterations:

- `for (const x of [...])` or `for (let x of [...])` over an array literal of number, string, boolean, or `null` literals (a negative number is fine);
- a counting loop `for (let i = a; i < b; i++)` over integer literals, with `<`, `<=`, `>` or `>=`, and `++`, `--`, `+= k` or `-= k`.

The variable gets a type annotation (`number`, or a union such as `string | number` for a mixed array).
A counting variable is declared with `let`, an `of` variable with the keyword the loop used.

It refuses when:

- the cursor is not on the header of such a loop, the source is not literal (a variable, a call element), the loop runs 0 or more than 10 times, the body is not a block or is empty, the loop uses `var`, `for await`, or a destructuring pattern, or the body assigns the loop variable, declares the same name directly in its block, or has a labeled statement (`not-an-unrollable-loop`);
- a `break` or `continue` in the body targets the loop, or has a label (`non-local-control-flow`);
- the workspace mentions a prototype (`prototype`, `__proto__`, `getPrototypeOf`) or an `iterator`, which could change how an array literal is iterated (`iteration-may-be-patched`);
- the loop header or the braces hold a comment that would be deleted (`comment-would-be-lost`);
- the variable's type can't be written as a simple annotation (`type-not-nameable`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts unroll-loop --experimental --workspace tsconfig.json --file src/scores.ts --at 12:5 [--apply] [--json]
```

See [the command line](command-line.md) for the options every command accepts.
