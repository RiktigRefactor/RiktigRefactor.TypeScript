function compute(value: number) {
    return /*[*/value * 2/*]*/ + 1;
}

if (compute(2) !== 5) throw new Error("compute");
export {};
