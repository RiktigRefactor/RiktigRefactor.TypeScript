export {};

function run(flag: boolean) {
    let sink: number;
    sink = 1;
    if (flag) {
        sink = 2;
    }
    /*|*/sink = 3;
    return flag;
}

if (run(true) !== true) throw new Error("run");
