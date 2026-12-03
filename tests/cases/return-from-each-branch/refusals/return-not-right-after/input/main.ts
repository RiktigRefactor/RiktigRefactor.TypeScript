export {};

let calls = 0;

function f(flag: boolean) {
    let v = 0;
    if (flag) {
        v = 1;
    } else {
        v = 2;
    }
    calls++;
    return /*|*/v;
}

if (f(true) !== 1 || f(false) !== 2 || calls !== 2) throw new Error("wrong");
