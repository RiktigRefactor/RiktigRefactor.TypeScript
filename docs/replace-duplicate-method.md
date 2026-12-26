# Replace Duplicate Method

Replace Duplicate Method deletes a function declaration that is identical to another one, and makes every call of it a call of the other.
The TypeScript form works on function declarations.
The cursor goes on the name of the duplicate, and `keep` is the location of the function to keep: a cursor on its declaration or on a use of it, in the request's file unless `file` says otherwise.

## Before

```ts
function addTax(price: number) { return price * 1.25; }
function withTax(price: number) { return price * 1.25; }
const total = addTax(100) + withTax(200);
```

## After

```ts
function addTax(price: number) { return price * 1.25; }
const total = addTax(100) + addTax(200);
```

Both functions must be declared in the same block or file, and must have the same tokens and syntax tree, with every name meaning the same in both.
Only their own names, `export` and `default`, the names of parameters, type parameters and variables, whitespace, comments, and the semicolon that ends a statement can differ.
A function that calls itself by its own name counts as the same as one that calls itself by the other name.

## Exported functions

An exported duplicate stays exported, as another name of the function to keep: `export { addTax as withTax };` takes the place of the declaration, and an `export { … }` of it names the function to keep.
So imports, barrels, `import * as`, `export default` and `import()` in other files go on to work, and their calls run the function to keep.
Code outside the workspace could be comparing the two or reading the name, so the result has the warning `visible-outside-workspace`.

## What is refused

It refuses when:

- the cursor is not on the name of a function declaration with a body, `keep` is not a function next to it, either function is ambient or has overloads, the duplicate is exported from a namespace, or the two are not proven to be the same, such as with other types, default values, modifiers or operators (`not-a-duplicate`);
- the duplicate is used other than as the callee of a plain call, such as passed as a callback, compared, or used with `new`, also in another file, or used in another file without being exported, because that would observe which function it is (`method-used-as-value`);
- the duplicate is exported, and its module is used as a whole value, such as `Object.values(module)` or `import().then(…)` (`method-used-as-value`), or the name is accessed on a value of type `any` or `unknown` (`dynamic-access-possible`);
- a name would mean something else after the change (`binding-would-change`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts replace-duplicate-method --experimental --workspace tsconfig.json --file src/foo.ts --at 12:10 --keep-at 3:10
```

See [the command line](command-line.md) for the options every command accepts.
