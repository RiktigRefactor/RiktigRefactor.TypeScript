function run(value: number) {
    const count = arguments.length;
    let result = 0;
    ({ result } = ((result: number, value: number, count: number): { result: number } => {
        result = value + count;
        return { result };
    })(result, value, count));
    return result;
}

if (run(1) !== 2) throw new Error("run");
