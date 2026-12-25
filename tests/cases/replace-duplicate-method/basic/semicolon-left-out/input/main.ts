export {};

function first(x: number) {
    const twice = x * 2;
    return twice;
}

function /*|*/second(x: number) {
    const twice = x * 2
    return twice
}

if (first(1) + second(2) !== 6) throw new Error("wrong");
