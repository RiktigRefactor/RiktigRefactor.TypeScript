function f(/*|*/a: number, /* the second */ b: number) {
    return a + b;
}

if (f(1, 2) !== 3) throw new Error("bad");
