function f(x: number) {
    switch (x) {
        case /*[*/1/*]*/:
            return "one";
        default:
            return "other";
    }
}

if (f(1) !== "one" || f(2) !== "other") throw new Error("f");
export {};
