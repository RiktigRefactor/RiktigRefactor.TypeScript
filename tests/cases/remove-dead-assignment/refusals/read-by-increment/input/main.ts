export {};

function run() {
    let sink: number;
    /*|*/sink = 0;
    sink++;
    return 1;
}

if (run() !== 1) throw new Error("run");
