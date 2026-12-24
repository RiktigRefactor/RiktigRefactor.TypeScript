export {};

function /*|*/add(a: number, b: number) { return a + b; }
if (add(1, /* right */ 2) !== 3) throw new Error("add");
