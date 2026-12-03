export {};

let state = 1;
function bump() {
    state *= 10;
    return state;
}
function readState() {
    return state;
}

function run() {
    const /*|*/bumped = bump();
    return readState() + bumped;
}

const result = run();
if (result !== 20) throw new Error(String(result));
