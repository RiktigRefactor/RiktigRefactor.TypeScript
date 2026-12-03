export {};

function run(flag: boolean) {
    let sink: number;
    if (flag) /*|*/sink = 1;
    return 1;
}

if (run(true) !== 1) throw new Error("run");
