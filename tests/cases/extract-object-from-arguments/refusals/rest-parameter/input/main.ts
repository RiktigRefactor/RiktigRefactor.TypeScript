export {};

function /*|*/f(a: number, ...rest: number[]) { return a + rest.length; }
if (f(1, 2, 3) !== 3) throw new Error("f");
