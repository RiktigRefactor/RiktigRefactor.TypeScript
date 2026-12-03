function compute(value: number) {
    const inner = /*[*/value * 2/*]*/;
    return eval("inner + 1");
}

if (compute(2) !== 5) throw new Error("compute");
export {};
