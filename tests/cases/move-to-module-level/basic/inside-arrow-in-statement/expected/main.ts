export {};

function inc(k: number) {
    return k + 1;
}

const run = (n: number) => {
    return inc(n);
};

if (run(1) !== 2) throw new Error("wrong");
