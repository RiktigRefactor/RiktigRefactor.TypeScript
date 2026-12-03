export {};

function f(flag: boolean) {
    let v = 0;
    if (flag) {
        v = 1;
    } else {
        v = 2;
    }
    return v;
}

if (/*|*/f(true) !== 1) throw new Error("wrong");
