export {};

function /*|*/dup(n: number) {
    return n + 1;
}

if (dup(1) !== 2) throw new Error("wrong");
