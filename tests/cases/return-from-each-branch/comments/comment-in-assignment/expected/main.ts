export {};

function f(flag: boolean) {
    let v = 0;
    if (flag) {
        return 1;
    } else {
        return 2;
    }
}

if (f(true) !== 1 || f(false) !== 2) throw new Error("wrong");
