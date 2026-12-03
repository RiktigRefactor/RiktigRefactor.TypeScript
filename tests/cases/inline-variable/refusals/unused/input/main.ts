export {};

function run() {
    const /*|*/unused = 1;
    return 2;
}

if (run() !== 2) throw new Error("run");
