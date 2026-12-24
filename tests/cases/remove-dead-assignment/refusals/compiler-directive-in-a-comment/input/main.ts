export {};

function run() {
    // @ts-ignore
    let /*|*/unused = 1;
    return 1;
}

if (run() !== 1) throw new Error("run");
