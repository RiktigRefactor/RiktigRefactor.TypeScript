# To do

## Remaining work

- Make the tool standalone (see [principles](https://github.com/RiktigRefactor/riktigrefactor.spec/blob/main/correctness-and-refusal-principles.md#standalone)): ship a single executable (Node SEA or `bun build --compile`) that includes `typescript`.
- Refuse cleanly when the repo uses a language version the bundled analyzer cannot parse, and when the repo's build tool is missing but needed.
- Extract Method refuses with `type-would-change` where only the order of a union's members differs between the two programs.
  With `"lib": ["es2023"]` and without `skipLibCheck`, extracting `form + "!"` from `export function describe(form: "one" | "value") { return form + "!"; }` is refused, as `form` would be `"value" | "one"`.
- `workspaceRoot` in a result uses `/` on Windows; the protocol asks for the OS's native form.
- JavaScript that belongs to the repo but that no tsconfig lists: change its uses too, instead of refusing.
- Replace Parameter with Value refuses when another project of the repository has the function but never calls it.
- A project that uses the built output of the changed one, through `references` or a workspace package, is refused; map the output to its source, as the editor does.
- Exported declarations: Convert to Instance Method refuses calls through `import * as` and re-exports by name, and Inline Variable refuses a variable that another file imports; rewrite those uses too.
- Over-refusal: the check of JavaScript that no tsconfig lists takes the file name of each changed file as a word to look for, so a changed `test.ts` makes a script that says "test" refuse (date-fns: `pkgs/tz/test/node`, which `perf/config.json` deletes).
  Proposal: count a file name only where the script has it in a module specifier; decide whether that stays sound.
- Change Comment and Remove Comment: have another model make an [adversarial pass](https://github.com/RiktigRefactor/RiktigRefactor.Spec/blob/main/hardening.md).
- Change Comment and Remove Comment look only at the errors of one project: with the `noUnusedLocals` of another tsconfig that has the file, removing the only `{@link}` to an import can be an error there.
- Refactorings other than Change Comment and Remove Comment refuse to drop only the directives in `src/lostComments.ts`; use the longer list of `src/commentReaders.ts` there, and answer hazard H-21 for them.
