export {};

function f(flag: boolean) {
    let v = 0;
    if (flag) {
        v = /* one */ 1;
    } else {
        v = 2;
    }
    return /*|*/v;
}

if (f(true) !== 1 || f(false) !== 2) throw new Error("wrong");
