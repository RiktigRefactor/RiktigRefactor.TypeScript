export {};

function /*|*/f(a: number, b = 1, c = 2) { return a + b + c; }
if (f(1) !== 4 || f(1, 5) !== 8) throw new Error("f");
