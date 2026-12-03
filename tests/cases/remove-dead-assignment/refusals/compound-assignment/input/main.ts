export {};

function run() {
    let total = 0;
    /*|*/total += 1;
    return 1;
}

if (run() !== 1) throw new Error("run");
