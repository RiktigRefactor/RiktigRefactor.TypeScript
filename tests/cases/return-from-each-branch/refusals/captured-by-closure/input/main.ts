export {};

let readLater = () => -1;

function f(flag: boolean) {
    let v = 0;
    readLater = () => v;
    if (flag) {
        v = 1;
    } else {
        v = 2;
    }
    return /*|*/v;
}

if (f(true) !== 1 || readLater() !== 1) throw new Error("wrong");
