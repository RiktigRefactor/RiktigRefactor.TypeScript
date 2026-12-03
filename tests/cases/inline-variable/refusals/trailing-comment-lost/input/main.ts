export {};

function run() {
    const /*|*/budget = 3; // retry budget
    return budget + 1;
}

if (run() !== 4) throw new Error("run");
