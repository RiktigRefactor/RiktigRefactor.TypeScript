export {};

function run() {
    let /*|*/count = 1;
    count = 2;
    return count;
}

if (run() !== 2) throw new Error("run");
