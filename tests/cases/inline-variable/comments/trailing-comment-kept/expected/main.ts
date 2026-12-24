export {};

function run() {
    // retry budget
    return 3 + 1;
}

if (run() !== 4) throw new Error("run");
