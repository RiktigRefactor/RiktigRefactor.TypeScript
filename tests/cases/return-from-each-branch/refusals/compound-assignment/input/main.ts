export {};

function f(flag: boolean) {
    let v = 1;
    if (flag) {
        v = 2;
    } else {
        v += 5;
    }
    return /*|*/v;
}

if (f(true) !== 2 || f(false) !== 6) throw new Error("wrong");
