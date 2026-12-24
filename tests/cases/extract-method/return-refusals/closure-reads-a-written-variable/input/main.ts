function run(): number {
    let total = 0;
    const read = () => total;
    /*[*/total = 5;
    return read();/*]*/
}

if (run() !== 5) throw new Error("run");

export {};
