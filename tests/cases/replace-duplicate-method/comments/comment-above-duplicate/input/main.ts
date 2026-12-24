export {};

function kept(n: number) {
    return n + 1;
}

// the same thing, again
function /*|*/dup(n: number) {
    return n + 1;
}

if (kept(1) !== 2 || dup(1) !== 2) throw new Error("wrong");
