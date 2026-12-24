import ts from "typescript";

/**
 * Names the module wrapper or the compiler's emitted code uses in a module's top-level scope:
 * the emitted code has no identifier in the source for the re-binding check to compare.
 */
export const namesTheEmittedModuleUses = new Set([
    ...["exports", "require", "module", "define", "System", "global", "globalThis"],
    ...["Object", "Array", "Symbol", "Promise", "Reflect", "WeakMap", "WeakSet", "Map", "Set", "Function"],
    ...["Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "String", "Number", "Boolean", "Math"],
    ...["Iterator", "AsyncIterator", "SuppressedError", "DisposableStack", "AsyncDisposableStack", "BigInt", "Proxy"],
]);

/** The names that the code emitted for JSX looks up in the file's scope, when the file may hold JSX. */
export function jsxFactoryNames(program: ts.Program, sourceFile: ts.SourceFile): Set<string> {
    const names = new Set<string>();
    if (sourceFile.languageVariant !== ts.LanguageVariant.JSX) return names;
    const options = program.getCompilerOptions();
    const firstName = (entity: string) => entity.split(".")[0];
    names.add(options.reactNamespace ?? "React");
    if (options.jsxFactory) names.add(firstName(options.jsxFactory));
    if (options.jsxFragmentFactory) names.add(firstName(options.jsxFragmentFactory));
    // `\w` would end a name at its first letter outside ASCII.
    const factoryPragma = /@jsx(?:Frag)?\s+((?:[\p{ID_Continue}$.]|\u200C|\u200D)+)/gu;
    for (const pragma of sourceFile.text.matchAll(factoryPragma)) names.add(firstName(pragma[1]));
    return names;
}

/** True for a name that a new declaration in the file could hide from the module wrapper or the emitted code. */
export function isUsedByEmittedCode(program: ts.Program, sourceFile: ts.SourceFile, name: string): boolean {
    return (
        name.startsWith("__") || namesTheEmittedModuleUses.has(name) || jsxFactoryNames(program, sourceFile).has(name)
    );
}
