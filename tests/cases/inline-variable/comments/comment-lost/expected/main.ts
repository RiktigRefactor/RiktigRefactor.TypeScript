export {};

function run() {
    return 3 + 1;
}

if (run() !== 4) throw new Error("run");
