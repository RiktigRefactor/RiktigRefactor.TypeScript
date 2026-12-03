export {};

function run() {
    let /*|*/size = 3;
    return { size }.size;
}

if (run() !== 3) throw new Error("run");
