function increment(values: IArguments) {
    values[0]++;
}

function run(value: number) {
    const all = [arguments];
    /*[*/increment(all[0]);
    return value;/*]*/
}

if (run(1) < 1) throw new Error("run");
