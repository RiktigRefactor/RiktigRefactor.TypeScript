function f(/*|*/s: string) {
    return s;
}

if (f("a") + f("b") !== "ab") throw new Error("bad");
