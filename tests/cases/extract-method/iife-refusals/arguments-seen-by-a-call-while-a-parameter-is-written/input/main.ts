function run(value: number) {
    const read = () => arguments[0] as number;
    let result = 0;
    /*[*/value = 9;
    result = read();/*]*/
    return result + value;
}

if (run(1) !== 10) throw new Error("run");
