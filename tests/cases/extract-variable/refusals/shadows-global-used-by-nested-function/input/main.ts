const rate = 3;
function compute(value: number) {
    const total = /*[*/value * 2/*]*/;
    function scale() {
        return rate;
    }
    return total * scale();
}

if (compute(2) !== 12) throw new Error("compute");
export {};
