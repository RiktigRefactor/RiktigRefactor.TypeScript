function run(value: number) {
    const count = arguments.length;
    let result = 0;
    /*[*/result = value + count;/*]*/
    return result;
}

if (run(1) !== 2) throw new Error("run");
