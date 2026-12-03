export {};

if (twice(4) !== 8 || double(5) !== 10) throw new Error("wrong");

function double(n: number) {
    return n + n;
}

function /*|*/twice(n: number) {
    return n + n;
}
