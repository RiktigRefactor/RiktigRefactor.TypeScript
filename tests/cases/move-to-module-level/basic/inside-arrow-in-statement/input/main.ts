export {};

const run = (n: number) => {
    function /*|*/inc(k: number) {
        return k + 1;
    }
    return inc(n);
};

if (run(1) !== 2) throw new Error("wrong");
