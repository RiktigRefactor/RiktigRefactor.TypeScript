export {};

function double(n: number) {
    return n * 2;
}

function outer(value: number) {
    return double(value);
}

if (outer(4) !== 8) throw new Error(String(outer(4)));
