export {};

function /*|*/add(a: number, b: number) { return a + b; }
const pair: [number, number] = [1, 2];
if (add(...pair) !== 3) throw new Error("add");
