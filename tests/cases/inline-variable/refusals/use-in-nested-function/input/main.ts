export {};

let calls = 0;
function next() {
    return ++calls;
}

function run() {
    const /*|*/id = next();
    return () => id;
}

if (run()() !== 1 || calls !== 1) throw new Error("run");
