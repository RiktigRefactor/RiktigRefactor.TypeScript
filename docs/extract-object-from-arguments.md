# Extract Object from Arguments

Extract Object from Arguments groups some adjacent parameters of a function declaration into a new interface, and replaces them with one destructured parameter.
The cursor goes on the function's name, in its declaration or at a call.
The body is unchanged, because the parameter destructures the object into the same names.

## Before

```ts
function quote(sku: string, price: number, qty = 1): number { return price * qty; }
const q = quote(sku(), price, qty());
```

## After

```ts
interface QuoteLine {
    readonly price: number;
    readonly qty?: number;
}

function quote(sku: string, { price, qty = 1 }: QuoteLine): number { return price * qty; }
const q = quote(sku(), { price, qty: qty() });
```

The interface is placed just before the function, and is exported when the function is.
Its members are `readonly`, and optional for `?` parameters and parameters with a default; the default moves into the destructuring pattern, where it applies when the property is `undefined`, just as it did for the argument.
Every call passes an object literal with the grouped arguments in their written order, so they are evaluated in the same order.
An argument that is the same identifier as its parameter becomes a shorthand property.
Trailing optional arguments that a call omits are omitted from its object.
The new parameter takes the position of the first grouped parameter.

It does not support a `parameterName` option (the parameter is always a destructuring pattern), and it works on function declarations only, not methods, arrow functions or function expressions.

It refuses when:

- the cursor is not on a function declaration with a body, or the function has overloads (`not-a-function`);
- a named parameter does not exist, is a rest parameter, or the parameters are not next to each other; or a call leaves out a required grouped argument, or every grouped argument (`not-a-parameter`);
- the function is used other than by a plain call, such as passed as a value or imported (`method-used-as-value`);
- a call spreads its arguments (`argument-not-same-literal`);
- the body uses `arguments` (`arguments-in-body`);
- the type name is already declared where the interface would go (`conflicting-declaration`);
- the type name is not a valid identifier (`invalid-identifier`);
- a parameter's type cannot be written at module level, such as one using the function's type parameter (`type-not-nameable`);

After the change it type-checks the result and re-binds every identifier.

For an exported function it also refuses when its module is used as a whole value, such as `Object.values(module)` or `import().then(…)` (`method-used-as-value`), or its name is accessed on a value of type `any` or `unknown` (`dynamic-access-possible`).

## Command

```shell
riktig-ts extract-object-from-arguments --experimental --workspace tsconfig.json --file src/order.ts --at 12:10 --parameters price,qty --type-name QuoteLine
```

See [the command line](command-line.md) for the options every command accepts.
