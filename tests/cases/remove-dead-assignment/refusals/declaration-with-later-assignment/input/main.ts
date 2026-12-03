export {};

function run() {
    let /*|*/sink = 1;
    sink = 2;
    return 1;
}

if (run() !== 1) throw new Error("run");
