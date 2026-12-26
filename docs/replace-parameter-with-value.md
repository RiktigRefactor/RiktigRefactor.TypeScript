# Replace Parameter with Value

Replace Parameter with Value removes a parameter that every call passes the same literal for, and declares it inside the function instead: `function pad(text: string, width: number) {...}` called only as `pad(x, 4)` becomes `function pad(text: string) { let width: number = 4; ... }` called as `pad(x)`.
The cursor goes on the parameter, in the function declaration or in a use of it in the body.
The parameter is removed from the declaration and its argument from every call in the workspace, including calls in other files.

## Before

```ts
function runningScore(scores: number[], result: string) {
    result += scores.join("-");
    return result;
}
const score = runningScore(game, "");
```

## After

```ts
function runningScore(scores: number[]) {
    let result: string = "";
    result += scores.join("-");
    return result;
}
const score = runningScore(game);
```

The new `let` keeps the parameter's name and type annotation and is the first statement of the body, after any directives such as `"use strict"`.
It is a `let` so a body that assigns the parameter keeps working; the value is not substituted into the uses (use Inline Variable for that afterwards, when nothing assigns it).

Every call must pass the same number, string, no-substitution template, boolean or `null` literal; a negative number counts.
Such a literal has no effect and cannot throw, so evaluating it in the body instead of at the call changes no order or count of evaluation.

It refuses when:

- the cursor is not on a plain parameter of a function declaration with a body, or the parameter is optional, defaulted or a rest parameter, the function has overloads, a later parameter's default reads it, or the function is never called (`not-a-parameter`);
- a call passes a different literal, a spread, no argument, or anything that is not an immutable literal such as a variable, call or object literal (`argument-not-same-literal`);
- the function is used other than by a plain call, such as passed as a callback or stored in a variable (`method-used-as-value`);
- the body uses `arguments` (`arguments-in-body`);
- the result would not type-check, for example because the body already declares `var` with the parameter's name (`would-introduce-errors`).

After the change it type-checks the result and re-binds every identifier.

For an exported function it also refuses when its module is used as a whole value, such as `Object.values(module)` or `import().then(…)` (`method-used-as-value`), or its name is accessed on a value of type `any` or `unknown` (`dynamic-access-possible`).

## Command

```shell
riktig-ts replace-parameter-with-value --experimental --workspace tsconfig.json --file src/pad.ts --at 12:30
```

See [the command line](command-line.md) for the options every command accepts.
