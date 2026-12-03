export {};

function run() {
    let moving = 1;
    moving = 2;
    let /*|*/copy = moving;
    return moving;
}

if (run() !== 2) throw new Error("run");
