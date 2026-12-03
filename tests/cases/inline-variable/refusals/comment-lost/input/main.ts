export {};

function run() {
    // The retry budget.
    const /*|*/budget = 3;
    return budget + 1;
}

if (run() !== 4) throw new Error("run");
