# Move to Module Level

Moves a nested function declaration that captures nothing from enclosing scopes to module level, just before the top-level statement that contains it.
The function keeps its text, re-indented to module level.
Its calls stay as they are, and now find it as a module-level function.

Put the cursor on the function's name.

## Before

```ts
function outer(value: number) {
    function double(n: number) {
        return n * 2;
    }
    return double(value);
}
```

## After

```ts
function double(n: number) {
    return n * 2;
}

function outer(value: number) {
    return double(value);
}
```

The function may be nested in blocks, other functions, or class methods.
It may use module-level names, globals, its own parameters, locals, type parameters and inner functions, and itself (recursion).

It refuses when:

- the cursor is not on the name of a function declaration with a body that is inside another statement of the module, or the function has overloads or is ambient (`not-a-nested-function`);
- the function uses a variable, parameter, type parameter, local type, sibling function, or `super` declared in an enclosing scope (`captures-variable`);
- the function is used other than by a plain call, such as returned or passed as a value: each run of the enclosing code creates another function object, and after the move there is only one (`method-used-as-value`);
- the module already declares, imports or can see the same name (`conflicting-declaration`);
- the function's name is one that the module system or the compiler's emitted code uses, such as `module` or an undeclared JSX factory (`runtime-protocol-name`);
- the file is not a module (`not-a-module`);
- the file calls `eval` directly (`direct-eval`);
- after the move a reference, in the moved function or elsewhere, would bind to a different declaration, such as a global of the same name used elsewhere in the module (`binding-would-change`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts move-to-module-level --experimental --workspace tsconfig.json --file src/order.ts --at 12:14
```

See [the command line](command-line.md) for the options every command accepts.
