function f(/*|*/a: number | string) {
    return String(a);
}

if (f(1) + f("1") !== "11") throw new Error("bad");
