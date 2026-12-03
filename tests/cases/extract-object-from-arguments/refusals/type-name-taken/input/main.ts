export {};

interface Config { readonly debug: boolean }
function /*|*/add(a: number, b: number) { return a + b; }
const config: Config = { debug: true };
if (add(1, 2) !== 3 || !config.debug) throw new Error("add");
