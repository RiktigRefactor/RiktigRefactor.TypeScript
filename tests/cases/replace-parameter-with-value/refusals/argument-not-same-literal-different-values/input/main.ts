function f(a: number, /*|*/b: number) {
    return a + b;
}

if (f(1, 2) !== 3) throw new Error("bad");
if (f(1, 3) !== 4) throw new Error("bad");
