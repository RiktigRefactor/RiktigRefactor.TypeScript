export {};

function run() {
    let counter = 1;
    const /*|*/snapshot = counter;
    counter = 2;
    return snapshot + counter;
}

if (run() !== 3) throw new Error("run");
