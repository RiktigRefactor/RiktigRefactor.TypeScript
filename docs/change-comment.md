# Change Comment and Remove Comment

These refactorings are experimental, as [all are](command-line.md): they need `--experimental`.

Change Comment replaces a comment with another one, and Remove Comment deletes it; both prove that the program stays the same.
The tool makes no claim that the new text is true, or that the old comment was not needed.
See the [specification's page](https://github.com/RiktigRefactor/RiktigRefactor.Spec/blob/main/refactorings/change-comment.md).

## Before

```ts
function widest(rows: string[]) {
    // get the rows
    // and sort them

    // sort rows by length
    const ordered = [...rows].sort((a, b) => a.length - b.length);
    return ordered[ordered.length - 1]; // last one
}
```

## After

Change Comment of the first comment to `// Ties keep their order.`, and Remove Comment of the other two:

```ts
function widest(rows: string[]) {
    // Ties keep their order.

    const ordered = [...rows].sort((a, b) => a.length - b.length);
    return ordered[ordered.length - 1];
}
```

## One whole comment

The range is exactly one whole comment, which is one of these:

- A block comment, `/* … */` or `/** … */`.
- All `//` comments, or all `///` comments, on consecutive lines that start in the same column, where only the first may have code before it.
  So comments after code on consecutive lines are separate.
- One line that [another tool](#comments-that-other-tools-read) or [the language](#comments-that-the-language-reads) reads, so `// @ts-ignore` between two other lines makes three comments.

A range that covers less or more is refused, and the refusal shows the whole comment at its start.
To drop only some lines, use Change Comment with all of it, and give the lines that stay.

What looks like a comment in a string, a template, a regular expression or the text of JSX is none, and `{/* … */}` in JSX has one.

## Layout

Change Comment puts the new text where the old comment was.
Its further lines lose the indentation that they have in common, and start in the column of the comment; those of a block comment get one more space where they all start with `*`.
Line breaks become those of the file.

Remove Comment deletes what the comment leaves behind:

- A comment alone on its lines goes with those lines.
  Of the blank lines before and after it, only the larger group stays, and none at the start or the end of the file.
- A comment after code goes with the whitespace before it.
- A comment before the code of its line goes with the whitespace after it.
- A comment inside code goes with the whitespace on both sides after `(` or `[` and before `)`, `]`, `;` or `,`.
  Elsewhere it goes with the whitespace before it where there is whitespace on both sides, and alone where there is whitespace on one side only, which stays.
  One space stays where the code would otherwise be other code, as in `return/* the count */total;`.

In JSX, `{/* … */}` becomes `{}`, an empty expression, which is no child of its element and writes no JavaScript.
With `"jsx": "preserve"` or `"react-native"`, the compiler leaves `{}` out of the JSX that it writes, so the removal is refused (`code-would-change`) where that would join two texts or trim a space.

## Why it preserves behavior

- The compiler reads the same tokens and the same syntax tree before and after.
  The tree tells more than the tokens: a block comment on several lines counts as a line break, so in `return /* … */ total;` it ends the statement.
- The comments that the language reads stay the same and apply to the same code, such as the line below `// @ts-ignore`.
- The compiler reports the same errors, also those that such comments hide, and writes the same JavaScript and declarations, apart from comments.

A program that reads its own source, such as with a function's `toString()`, or depends on line numbers, such as in a stack trace, can notice the edit; see the [limitations](limitations.md).

## Comments that the language reads

Such a comment can change what the compiler accepts or writes, or what a bundler or runtime makes of the program.
The edit is refused (`comment-read-by-language`) when the old or the new comment is one, or when another one would apply to other code after it.

| Comment | Where | Source |
| --- | --- | --- |
| `#!/usr/bin/env node` | The first line | [ECMAScript](https://github.com/tc39/proposal-hashbang) |
| `// @ts-ignore` | At the start of a line of the comment | [TypeScript](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-9.html) |
| `// @ts-expect-error` | At the start of a line of the comment | [TypeScript](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-9.html) |
| `// @ts-nocheck` | Before the code | [TypeScript](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-7.html) |
| `// @ts-check` | Before the code | [TypeScript](https://www.typescriptlang.org/docs/handbook/intro-to-js-ts.html) |
| `/// <reference types="node" />` | Before the code | [TypeScript](https://www.typescriptlang.org/docs/handbook/triple-slash-directives.html) |
| `/// <amd-module name="orders" />` | Before the code | [TypeScript](https://www.typescriptlang.org/docs/handbook/triple-slash-directives.html) |
| `/** @jsx h */` | Anywhere | [TypeScript](https://www.typescriptlang.org/tsconfig/#jsxFactory) |
| `/** @jsxFrag Fragment */` | Anywhere | [TypeScript](https://www.typescriptlang.org/tsconfig/#jsxFragmentFactory) |
| `/** @jsxImportSource preact */` | Anywhere | [TypeScript](https://www.typescriptlang.org/tsconfig/#jsxImportSource) |
| `/** @jsxRuntime automatic */` | Anywhere | [TypeScript](https://www.typescriptlang.org/tsconfig/#jsx) |
| `/** @internal */` | Anywhere | [TypeScript](https://www.typescriptlang.org/tsconfig/#stripInternal) |
| `/** @type {number} */` | Every `/** … */` of a JavaScript file | [TypeScript](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html) |
| `/* @__PURE__ */` | Anywhere | [Compiler notations](https://github.com/javascript-compiler-hints/compiler-notations-spec) |
| `/* #__NO_SIDE_EFFECTS__ */` | Anywhere | [Compiler notations](https://github.com/javascript-compiler-hints/compiler-notations-spec) |
| `/*@__INLINE__*/` | Anywhere | [Terser](https://github.com/terser/terser#annotations) |
| `/* webpackChunkName: "orders" */` | A block comment | [webpack](https://webpack.js.org/api/module-methods/#magic-comments) |
| `/* turbopackIgnore: true */` | A block comment | [Turbopack](https://github.com/vercel/next.js) |
| `/* @vite-ignore */` | Anywhere | [Vite](https://github.com/vitejs/vite) |
| `/* @ngInject */` | Anywhere | [ng-annotate](https://github.com/olov/ng-annotate) |
| `// @deno-types="./orders.d.ts"` | Anywhere | [Deno](https://github.com/denoland/deno) |
| `// @bun` | Before the code | [Bun](https://github.com/oven-sh/bun) |
| `//# sourceMappingURL=orders.js.map` | Anywhere | [Source map](https://github.com/tc39/ecma426) |
| `//# sourceURL=orders.js` | Anywhere | [Source map](https://github.com/tc39/ecma426) |

`@internal` is refused whether or not the project has `stripInternal`, as another build of it can.

## Comments that other tools read

The program is the same without them, so the refactoring goes on, with the warning `tool-may-read-comment` when the old or the new comment looks like one of these.
They are found also further on in a comment, as in `// why // NOSONAR`.
The tool does not know every such comment, so having no warning proves nothing.

| Comment | Read by | Source |
| --- | --- | --- |
| `// eslint-disable-next-line no-console` | a linter | [ESLint](https://github.com/eslint/eslint) |
| `/* eslint no-console: "off" */` | a linter | [ESLint](https://github.com/eslint/eslint) |
| `/* global window */` | a linter | [ESLint](https://github.com/eslint/eslint) |
| `// @eslint-ignore` | a linter | [ESLint](https://github.com/eslint/eslint) |
| `// falls through` | a linter | [ESLint](https://github.com/eslint/eslint) |
| `// tslint:disable` | a linter | [TSLint](https://github.com/palantir/tslint) |
| `// oxlint-disable-next-line no-debugger` | a linter | [Oxlint](https://github.com/oxc-project/oxc) |
| `// biome-ignore lint: generated` | a linter | [Biome](https://github.com/biomejs/biome) |
| `// deno-lint-ignore no-explicit-any` | a linter | [deno_lint](https://github.com/denoland/deno_lint) |
| `/* stylelint-disable */` | a linter | [Stylelint](https://github.com/stylelint/stylelint) |
| `// prettier-ignore` | a formatter | [Prettier](https://github.com/prettier/prettier) |
| `/** @format */` | a formatter | [Prettier](https://github.com/prettier/prettier) |
| `/* GraphQL */` | a formatter | [Prettier](https://github.com/prettier/prettier) |
| `// deno-fmt-ignore` | a formatter | [Deno](https://github.com/denoland/deno) |
| `// dprint-ignore` | a formatter | [dprint](https://github.com/dprint/dprint) |
| `// clang-format off` | a formatter | [ClangFormat](https://clang.llvm.org/docs/ClangFormatStyleOptions.html) |
| `// @formatter:off` | a formatter | [JetBrains IDEs](https://www.jetbrains.com/help/idea/reformat-and-rearrange-code.html) |
| `/* istanbul ignore next */` | a coverage tool | [Istanbul](https://github.com/istanbuljs/istanbuljs) |
| `/* c8 ignore start */` | a coverage tool | [c8](https://github.com/bcoe/c8) |
| `/* v8 ignore next */` | a coverage tool | [Vitest](https://github.com/vitest-dev/vitest) |
| `/* node:coverage disable */` | a coverage tool | [Node.js](https://github.com/nodejs/node) |
| `// @vitest-environment jsdom` | a test runner | [Vitest](https://github.com/vitest-dev/vitest) |
| `/** @jest-environment jsdom */` | a test runner | [Jest](https://github.com/jestjs/jest) |
| `// Stryker disable next-line all` | a mutation tester | [StrykerJS](https://github.com/stryker-mutator/stryker-js) |
| `// @flow strict` | a type checker | [Flow](https://github.com/facebook/flow) |
| `// $FlowFixMe` | a type checker | [Flow](https://github.com/facebook/flow) |
| `/* @vue-ignore */` | a type checker | [Vue language tools](https://github.com/vuejs/language-tools) |
| `/*! Orders 1.0 */` | a minifier or bundler that keeps legal comments | [esbuild](https://github.com/evanw/esbuild) |
| `/** @license MIT */` | a minifier or bundler that keeps legal comments | [Terser](https://github.com/terser/terser) |
| `/* @preserve */` | a minifier or bundler that keeps legal comments | [Terser](https://github.com/terser/terser) |
| `// SPDX-License-Identifier: MIT` | a license scanner | [SPDX](https://spdx.dev/learn/handling-license-info/) |
| `// NOSONAR` | a security scanner | [SonarJS](https://github.com/SonarSource/SonarJS) |
| `// nosemgrep` | a security scanner | [Semgrep](https://semgrep.dev/docs/ignoring-files-folders-code) |
| `// gitleaks:allow` | a security scanner | [Gitleaks](https://github.com/gitleaks/gitleaks) |
| `// pragma: allowlist secret` | a security scanner | [detect-secrets](https://github.com/Yelp/detect-secrets) |
| `// codeql[js/xss]` | a security scanner | [CodeQL](https://github.com/github/codeql) |
| `// cspell:ignore riktig` | a spelling checker | [CSpell](https://cspell.org/docs/Configuration/document-settings) |
| `// codespell:ignore` | a spelling checker | [codespell](https://github.com/codespell-project/codespell) |
| `// begin-snippet: total` | a documentation tool | [MarkdownSnippets](https://github.com/SimonCropp/MarkdownSnippets) |
| `// end-snippet` | a documentation tool | [MarkdownSnippets](https://github.com/SimonCropp/MarkdownSnippets) |
| `// [START total]` | a documentation tool | [snippet-bot](https://github.com/googleapis/repo-automation-bots) |
| `// #docregion total` | a documentation tool | [Angular](https://github.com/angular/angular) |
| `/** @packageDocumentation */` | a documentation tool | [TSDoc](https://github.com/microsoft/tsdoc) |
| `/** @public */` | a documentation tool | [API Extractor](https://github.com/microsoft/rushstack) |
| `/* @refresh reset */` | a hot reloader | [React Fast Refresh](https://github.com/facebook/react) |
| `/** @deprecated Use total. */` | an editor | [TypeScript](https://github.com/microsoft/TypeScript) |
| `// #region Totals` | an editor | [Visual Studio Code](https://code.visualstudio.com/docs/editing/codebasics) |
| `// noinspection JSUnusedGlobalSymbols` | an editor | [JetBrains IDEs](https://www.jetbrains.com/help/idea/disabling-and-enabling-inspections.html) |
| `/* language=SQL */` | an editor | [JetBrains IDEs](https://www.jetbrains.com/help/idea/using-language-injections.html) |
| `// vim: set ts=4:` | an editor | [Vim](https://vimhelp.org/options.txt.html) |

`/*!`, `@license` and `@preserve` are here because they decide only whether a comment stays in what is written: the compiler with `removeComments`, or a minifier.
`@vitest-environment` and `@jest-environment` change how a test runs, so run the test after such a change.
`TODO` and the like, which editors list, are not recognized.

## What is refused

| Code | Reason |
| --- | --- |
| `not-one-whole-comment` | The range is not exactly one whole comment. |
| `new-text-not-one-comment` | The new text is empty, or would not be one whole comment in the file: it has a line that is no comment, ends early, is a `//` comment where code follows, or joins a comment beside it. |
| `comment-unchanged` | The comment has the new text already. |
| `comment-read-by-language` | [The language reads](#comments-that-the-language-reads) the old or the new comment, or another one that would apply to other code. |
| `code-would-change` | The compiler would read or write other code. |
| `would-introduce-errors` | The compiler would report other errors, for example because with `noUnusedLocals` a `{@link total}` was the only use of an import. |

TypeScript has no [caller information](https://github.com/RiktigRefactor/RiktigRefactor.Spec/blob/main/correctness-and-refusal-principles.md#caller-information) that such an edit can change, so `--allow-caller-info-changes` is accepted and has no effect.

## Commit message

The [suggested message](command-line.md) starts with `. c`, for a change of comments only.
It names the declaration on the line below the comment, or else the innermost one around it, or else the file.
Variables and object members inside a function count only when they are functions or classes.

## Command

```shell
riktig-ts change-comment --experimental --workspace tsconfig.json --file src/rows.ts --selection-pattern '(// get the rows\n    // and sort them)' --new-text '// Ties keep their order.'
riktig-ts remove-comment --experimental --workspace tsconfig.json --file src/rows.ts --selection-pattern '(// last one)'
```

`--new-text -` reads the new comment from stdin, as UTF-8, since not every shell can give an argument of several lines.

See [the command line](command-line.md) for the options every command accepts.
