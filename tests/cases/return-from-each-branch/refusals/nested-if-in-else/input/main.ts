export {};

function f(a: boolean, b: boolean) {
    let v = 0;
    if (a) {
        v = 1;
    } else {
        if (b) {
            v = 2;
        } else {
            v = 3;
        }
    }
    return /*|*/v;
}

if (f(true, false) !== 1 || f(false, true) !== 2 || f(false, false) !== 3) throw new Error("wrong");
