export {};

function run() {
    let /*|*/hidden = 42;
    return eval("hidden");
}

if (run() !== 42) throw new Error("run");
