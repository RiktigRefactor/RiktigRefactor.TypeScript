# Replace Duplicate Method

Replace Duplicate Method deletes a function declaration that is identical to another one, and makes every call of it a call of the other.
The TypeScript form works on function declarations.
The cursor goes on the name of the duplicate, and `keep` is the location of the function to keep: a cursor on its declaration or on a use of it, in the request's file unless `file` says otherwise.

```ts
// before
function addTax(price: number) { return price * 1.25; }
function withTax(price: number) { return price * 1.25; }
const total = addTax(100) + withTax(200);

// after
function addTax(price: number) { return price * 1.25; }
const total = addTax(100) + addTax(200);
```

Both functions must be declared in the same block or file, must not be exported, and must be the same apart from their own names, whitespace and comments.
A function that calls itself by its own name counts as the same as one that calls itself by the other name.

It refuses when:

- the cursor is not on the name of a function declaration with a body, `keep` is not a function next to it, either function is exported, ambient or has overloads, or the two differ in parameters, types, default values, modifiers or body (`not-a-duplicate`);
- the duplicate is used other than as the callee of a plain call, such as passed as a callback, compared, or used with `new`, or used in another file, because that would observe which function it is (`method-used-as-value`);
- the duplicate has a comment above it or after it on its line, which deleting it would lose (`comment-would-be-lost`);
- a name would mean something else after the change (`binding-would-change`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts replace-duplicate-method --experimental --workspace tsconfig.json --file src/foo.ts --at 12:10 --keep-at 3:10
```

See [the command line](command-line.md) for the options every command accepts.
