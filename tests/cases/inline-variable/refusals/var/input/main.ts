export {};

function run() {
    var /*|*/count = 1;
    return count + 1;
}

if (run() !== 2) throw new Error("run");
