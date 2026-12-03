function f(b: number = 4) {
    let a: number = 1;
    return a + b;
}

if (f(2) !== 3) throw new Error("bad");
