function f(/*|*/a?: number) {
    return (a ?? 0) + 1;
}

if (f(1) !== 2) throw new Error("bad");
