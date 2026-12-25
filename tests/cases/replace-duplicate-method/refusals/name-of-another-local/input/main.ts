export {};

function first(a: number, b: number) {
    return a - b;
}

function /*|*/second(b: number, a: number) {
    return a - b;
}

if (first(3, 1) !== 2 || second(3, 1) !== -2) throw new Error("wrong");
