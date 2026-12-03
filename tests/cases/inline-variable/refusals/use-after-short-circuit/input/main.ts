export {};

let calls = 0;
function next() {
    return ++calls;
}

function run(flag: boolean) {
    const /*|*/id = next();
    return flag && id;
}

if (run(false) !== false || calls !== 1) throw new Error("run");
