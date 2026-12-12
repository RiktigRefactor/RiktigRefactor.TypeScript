function latest() {
    let count = 1;
    let seen = 0;
    const bump = () => (eval)("count = 2") as unknown;
    /*[*/bump();
    seen = count;/*]*/
    return seen;
}

if (latest() !== 2) throw new Error(String(latest()));

export {};
