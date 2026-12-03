function f(/*|*/a: number, b: number = 4) {
    return a + b;
}

if (f(1, 2) !== 3) throw new Error("bad");
