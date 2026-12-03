export {};

function /*|*/inc(a: number) { return a + 1; }
if ([1, 2].map(inc).join() !== "2,3") throw new Error("map");
