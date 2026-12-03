function compute(value: number) {
    return Math.max(/*[*/value * 2/*]*/, 1);
}

if (compute(2) !== 4) throw new Error("compute");
export {};
