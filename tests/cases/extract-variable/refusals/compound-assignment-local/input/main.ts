function run() {
    let total = 1;
    const reset = () => {
        total = 50;
        return 1;
    };
    total += /*[*/reset()/*]*/;
    return total;
}

if (run() !== 2) throw new Error("run");
export {};
