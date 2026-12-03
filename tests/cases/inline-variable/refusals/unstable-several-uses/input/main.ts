export {};

let calls = 0;
function next() {
    return ++calls;
}

function run() {
    const /*|*/id = next();
    return id + id;
}

if (run() !== 2) throw new Error("run");
