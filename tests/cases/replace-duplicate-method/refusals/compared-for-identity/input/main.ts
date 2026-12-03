export {};

function keep(n: number) {
    return n;
}

function /*|*/dup(n: number) {
    return n;
}

const same: unknown = dup;
if (same === keep || same !== dup || keep(1) !== 1) throw new Error("identity changed");
