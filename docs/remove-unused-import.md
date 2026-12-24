# Remove Unused Import

Remove Unused Import deletes one name bound by an import declaration when nothing in the program refers to it.
The cursor is on the bound name: a default binding, a namespace binding, or a named specifier (on its local alias, if it has one).

```ts
// before
import greet, { value, other as unusedAlias } from "./lib";
console.log(value);

// after removing greet, then unusedAlias
import { value } from "./lib";
console.log(value);
```

When other bindings remain, the import clause is rewritten without the removed one (a `type` modifier on the clause is kept).
When nothing else would remain, the whole import declaration is deleted.

TypeScript's emit already elides an import whose bindings are never used as values, so removing it does not change what the compiled program does.
Node.js can also run TypeScript files itself; it keeps every import, so the last binding of an import is not removed where that seems possible.
It refuses when:

- the name is still referenced, as a value, in a type position, through `typeof`, in a shorthand property, or by an `export { name }` (`binding-is-used`);
- the cursor is not on a name an import declaration binds, or the import has attributes (`not-an-import`);
- the deleted import declaration or the rewritten import clause contains a comment (`comment-would-be-lost`);
- the compiler options keep imports as written (`verbatimModuleSyntax`, `preserveValueImports`, or `importsNotUsedAsValues: "preserve"`), because then the imported module would stop running (`import-has-side-effects`);
- nothing else of the import would remain, and the import may be kept at run time: the file is JavaScript, the specifier ends with `.ts`, or `allowImportingTsExtensions`, `erasableSyntaxOnly` or `rewriteRelativeImportExtensions` is on (`import-has-side-effects`).

After the change it type-checks the result and re-binds every identifier.

## Command

```shell
riktig-ts remove-unused-import --experimental --workspace tsconfig.json --file src/order.ts --at 1:10
```

See [the command line](command-line.md) for the options every command accepts.
