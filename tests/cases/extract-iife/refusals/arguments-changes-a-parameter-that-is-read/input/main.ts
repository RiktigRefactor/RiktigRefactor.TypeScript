function run(value: number) {
    const all = arguments;
    let result = 0;
    /*[*/all[0] = 9;
    result = value;/*]*/
    return result;
}

if (run(1) !== 1) throw new Error("run");
