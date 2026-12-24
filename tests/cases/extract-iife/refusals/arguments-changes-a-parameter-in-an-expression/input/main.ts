function run(value: number) {
    const all = arguments;
    return /*[*/((all[0] = 5), value)/*]*/;
}

if (run(1) !== 1) throw new Error("run");
