# Extract Method

Extract Method moves a selected expression, or whole statements of one block, into a new function, and calls it where the selection was:

## Before

```ts
export function invoice(price: number, qty: number) {
    const total = price * qty;
    return total;
}
```

## After

```ts
export function invoice(price: number, qty: number) {
    const total = computeTotal(price, qty);
    return total;
}

function computeTotal(price: number, qty: number): number {
    return price * qty;
}
```

It is [Extract Non-capturing Lambda / IIFE](extract-iife.md) with a name and a new home, and shares its analysis: the selection, the data flow and the refusals are the same, except where this page says otherwise.
Local variables of enclosing functions become parameters, in the order the selection first uses them, with the type the selection sees.
Statements that assign variables declared before them return them: one variable directly (`a = next(a);`), several in an object that is assigned back (`({ a, b } = next(a, b));`).
Type parameters of enclosing functions and classes that the selection or the signature mentions become the new function's own, with the same constraints, and the call names them (`pick<T, K>(item, key)`).

A selection that returns is accepted, called and refused as in [Extract IIFE](extract-iife.md#a-selection-that-returns): the call is `return computeTotal(…)`, or a bare call in a constructor, a setter and an async generator.

## Where the function goes

The new function is a function declaration at the top level of the module, after the top-level statement that holds the selection.
A function declaration is hoisted, so it exists before any code of the module runs.

When the selection uses `this`, or a `private`, `protected` or `#` member, and is in a class declaration, the new function is instead a `static #name` method of the innermost class, declared after the member that holds the selection:

### Before

```ts
class Doubler {
    factor = 2;
    apply(value: number) {
        return value * this.factor;
    }
}
```

### After

```ts
class Doubler {
    factor = 2;
    apply(value: number) {
        return Doubler.#scale(this, value);
    }

    static #scale(self: Doubler, value: number): number {
        return value * self.factor;
    }
}
```

`this` is passed as a first parameter named `self`, and each `this` of the selection that means the enclosing function's `this` is rewritten to `self`; a `this` inside a nested function or class member that has its own stays.
`self` has the type `this` had: the class with its type parameters, `typeof Doubler` in a static member, or the declared type of `this` outside a class.
`Doubler.#scale` checks the brand of the class itself, so the call works also when the method runs on another object, where `this.#scale()` would throw.
Outside a class, a selection that uses `this` becomes a function at the top level that takes `self`.

## Refusals

It refuses whatever Extract Non-capturing Lambda / IIFE refuses (also `super`, `arguments` and `new.target`, and a `let`, `const` or class that is declared in the selection and used after it), and also when:

- the selection is not in the body of a function, method, constructor or accessor: at module level, in a field initializer, a static block, or a parameter's default value;
- an enclosing function has a directive other than `"use strict"`, or a modifier the tool does not know;
- the new name is not an identifier or is a keyword; the file already declares or uses it, as any kind of name; a declaration with that name is visible in the file, such as a global; or it is a name the runtime, the module system or the compiler's emitted code looks up (`then`, `exports`, `Object`, a name that starts with `__`, the JSX factory);
- the selection uses a name that the new place can't see: a local function, class, enum or type of the enclosing function, or a member of a namespace;
- a declaration around the selection hides a name that the compiled code uses without the source naming it, such as the JSX factory, `require` or `exports`;
- a type in the new function's signature can't be named at the new place;
- the function has to be a top-level function and the file is a script, where it would be a global;
- the function has to be a `static #` method and the class is a class expression, has no name, has a decorator (which can replace what the class name means), has its name hidden at the selection, the selection is in a computed member name (evaluated before the class name is bound), or the target has no `#` names;
- the selection uses `this` and also the name `self`;
- the selection uses `this` as a type, or an expression has the polymorphic `this` type (`return this`, a method that returns `this`);
- an expression of the selection would have another type in the new function, for example because it lost a narrowing made outside the selection;
- the selection uses `this` in the constructor of a derived class, other than after a `super(...)` statement of the constructor's body;
- the selection assigns a variable named `__proto__` and another one, which would be returned together in an object literal;
- the file has a `@ts-nocheck` comment, so the compiler would not report what the extraction breaks;
- the file calls `eval` directly.

After extracting, it type-checks the result, checks that every expression of the selection and the call have the types they had, and checks that every name binds as before: the selection's locals to the new parameters, the call to the new function, and no existing name to the new function.

## Limitations

- A function or class expression that gets its `name` from the variable it is assigned to (`const double = (n) => n * 2`) loses that name when the selection is exactly that expression; see [limitations](limitations.md).
- A variable that is declared before the selection and first assigned in it is passed in, so the compiler rejects the result as a use before assignment, and the tool refuses.
- `allowCallerInfoChanges` is not an option: TypeScript has no caller information that the compiler takes from the source text.
- The class form is checked against the code the TypeScript compiler emits; another compiler that lowers `#` names differently is not accounted for.

## Command

```shell
riktig-ts extract-method --experimental --workspace tsconfig.json --file src/order.ts --from 12:19 --to 12:30 --new-name computeTotal
```

See [the command line](command-line.md) for the options every command accepts, and [hazards](hazards.md) for how it answers each hazard of the specification.
