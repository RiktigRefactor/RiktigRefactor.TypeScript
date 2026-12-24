function f(a: number) {
    let b: number = 2;
    return a + b;
}

if (f(1) !== 3) throw new Error("bad");
