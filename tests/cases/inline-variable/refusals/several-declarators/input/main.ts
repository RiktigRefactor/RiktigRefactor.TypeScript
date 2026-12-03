export {};

function run() {
    const /*|*/a = 1, b = 2;
    return a + b;
}

if (run() !== 3) throw new Error("run");
