function run(value: number) {
    const /*|*/before = value;
    arguments[0] = 9;
    return before;
}

if (run(1) !== 1) throw new Error("run");
