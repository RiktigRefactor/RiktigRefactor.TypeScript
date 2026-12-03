function f(a: number, /*|*/b: number | undefined) {
    return b === undefined ? a : a + b;
}

if (f(1, 2) !== 3) throw new Error("bad");
// @ts-expect-error the second argument is missing
if (f(1) !== 1) throw new Error("bad");
