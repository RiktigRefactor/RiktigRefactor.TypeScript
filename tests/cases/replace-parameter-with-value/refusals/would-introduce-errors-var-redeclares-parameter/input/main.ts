function f(/*|*/a: number, b: number) {
    var a = b + 1;
    return a;
}

if (f(1, 2) !== 3) throw new Error("bad");
