export {};

function run() {
    let /*|*/unused = [1, /* second */ 2];
    return 1;
}

if (run() !== 1) throw new Error("run");
