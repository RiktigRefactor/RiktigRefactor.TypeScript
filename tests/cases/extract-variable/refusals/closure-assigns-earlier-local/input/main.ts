function run() {
    let n = 1;
    const bump = () => {
        n = 10;
        return 1;
    };
    return n + /*[*/bump()/*]*/;
}

if (run() !== 2) throw new Error("run");
export {};
