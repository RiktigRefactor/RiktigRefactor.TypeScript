function f(a: number) {
    const /*|*/b = 2;
    return a + b;
}

if (f(1) !== 3) throw new Error("bad");
