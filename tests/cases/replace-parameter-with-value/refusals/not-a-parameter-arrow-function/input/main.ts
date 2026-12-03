const f = (/*|*/a: number) => a + 1;

if (f(1) !== 2) throw new Error("bad");
