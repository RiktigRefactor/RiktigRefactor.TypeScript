function run(value: number) {
    function count(..._values: unknown[]) {
        const all = arguments;
        return all.length;
    }
    let result = 0;
    /*[*/result = value + count(1, 2);/*]*/
    return result;
}

if (run(1) !== 3) throw new Error("run");
