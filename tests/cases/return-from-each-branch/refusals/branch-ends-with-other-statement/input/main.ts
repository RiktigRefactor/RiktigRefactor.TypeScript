export {};

let calls = 0;
function note() { calls++; }

function f(flag: boolean) {
    let v = 0;
    if (flag) {
        v = 1;
        note();
    } else {
        v = 2;
    }
    return /*|*/v;
}

if (f(true) !== 1 || f(false) !== 2 || calls !== 1) throw new Error("wrong");
