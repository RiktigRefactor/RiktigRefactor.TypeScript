export {};

function kept(n: number) {
    return n + 1;
}

if (kept(1) !== 2 || kept(1) !== 2) throw new Error("wrong");
