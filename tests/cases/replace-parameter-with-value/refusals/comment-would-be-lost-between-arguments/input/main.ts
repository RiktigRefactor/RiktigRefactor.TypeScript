function f(/*|*/a: number, b: number) {
    return a + b;
}

if (f(1, /* two */ 2) !== 3) throw new Error("bad");
