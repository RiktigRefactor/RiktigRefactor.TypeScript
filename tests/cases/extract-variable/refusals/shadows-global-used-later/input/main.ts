const rate = 3;
function compute(value: number) {
    const doubled = /*[*/value * 2/*]*/;
    return doubled * rate;
}

if (compute(2) !== 12) throw new Error("compute");
export {};
