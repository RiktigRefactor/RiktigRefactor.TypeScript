function f(a: number, /*|*/b: number) {
    return a + b;
}

const args: [number, number] = [1, 2];
if (f(...args) !== 3) throw new Error("bad");
if (f(1, 2) !== 3) throw new Error("bad");
