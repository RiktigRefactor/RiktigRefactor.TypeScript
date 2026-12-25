export {};

function first(x: number) {
    return x;
}

function /*|*/second(x: number) {
    return
    x;
}

if (first(2) !== 2 || second(2) !== undefined) throw new Error("wrong");
