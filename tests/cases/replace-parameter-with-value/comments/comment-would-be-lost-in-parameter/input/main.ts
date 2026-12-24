function f(a: number, /*|*/b: /* units */ number) {
    return a + b;
}

if (f(1, 2) !== 3) throw new Error("bad");
