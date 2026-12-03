function f(/*|*/...rest: number[]) {
    return rest.length;
}

if (f(1) !== 1) throw new Error("bad");
