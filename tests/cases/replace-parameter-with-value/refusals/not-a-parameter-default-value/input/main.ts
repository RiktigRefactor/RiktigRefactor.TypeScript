function f(/*|*/a: number = 1) {
    return a + 1;
}

if (f(1) !== 2) throw new Error("bad");
