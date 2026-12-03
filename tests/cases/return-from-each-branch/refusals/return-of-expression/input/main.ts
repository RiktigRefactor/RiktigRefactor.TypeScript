export {};

function f(flag: boolean) {
    let v = 0;
    if (flag) {
        /*|*/v = 1;
    } else {
        v = 2;
    }
    return v + 1;
}

if (f(true) !== 2 || f(false) !== 3) throw new Error("wrong");
