export {};

function f(flag: boolean) {
    let v = 1;
    if (flag) {
        v = 2;
    }
    return /*|*/v;
}

if (f(true) !== 2 || f(false) !== 1) throw new Error("wrong");
