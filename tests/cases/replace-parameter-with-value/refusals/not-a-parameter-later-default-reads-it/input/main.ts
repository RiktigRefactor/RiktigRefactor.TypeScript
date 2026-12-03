function f(/*|*/a: number, b: number = a + 1) {
    return a + b;
}

if (f(1, 5) !== 6) throw new Error("bad");
if (f(1, 5) !== 6) throw new Error("bad");
