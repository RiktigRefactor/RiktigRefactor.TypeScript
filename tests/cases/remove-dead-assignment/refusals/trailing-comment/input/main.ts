export {};

function run() {
    let /*|*/unused = 1; // explains unused
    return 1;
}

if (run() !== 1) throw new Error("run");
