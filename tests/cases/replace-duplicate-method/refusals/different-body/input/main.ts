export {};

function inc(n: number) {
    return n + 1;
}

function /*|*/inc2(n: number) {
    return n + 2;
}

if (inc(1) !== 2 || inc2(1) !== 3) throw new Error("wrong");
