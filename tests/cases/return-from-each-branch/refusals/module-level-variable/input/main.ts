export {};

let shared = 0;

function f(flag: boolean) {
    if (flag) {
        shared = 1;
    } else {
        shared = 2;
    }
    return /*|*/shared;
}

if (f(true) !== 1 || shared !== 1) throw new Error("wrong");
