export {};

let calls = 0;
function next() {
    return ++calls;
}

function run(flag: boolean) {
    const /*|*/id = next();
    return flag ? id : 0;
}

if (run(false) !== 0 || calls !== 1) throw new Error("run");
