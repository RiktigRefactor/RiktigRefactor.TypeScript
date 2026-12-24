export {};

function run() {
    // explains unused
    return 1;
}

if (run() !== 1) throw new Error("run");
