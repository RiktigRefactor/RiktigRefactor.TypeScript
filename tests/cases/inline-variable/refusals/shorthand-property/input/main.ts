export {};

function run() {
    const /*|*/size = 3;
    return { size }.size;
}

if (run() !== 3) throw new Error("run");
