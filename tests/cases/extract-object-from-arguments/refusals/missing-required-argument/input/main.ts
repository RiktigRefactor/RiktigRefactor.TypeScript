export {};

function /*|*/f(a: number, b: number) { return a + (b ?? 10); }
// @ts-expect-error missing argument on purpose
if (f(1) !== 11) throw new Error("f");
