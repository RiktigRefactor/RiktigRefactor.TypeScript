function f(b: number) {
    let a: number = 1;
    return a + b;
}

if (f(2) !== 3) throw new Error("bad");
