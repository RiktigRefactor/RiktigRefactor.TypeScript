export {};

const trace: number[] = [];

function f(flag: boolean) {
    let v = 0;
    try {
        if (flag) {
            v = 1;
        } else {
            v = 2;
        }
        return /*|*/v;
    } finally {
        trace.push(v);
    }
}

if (f(true) !== 1 || trace.join() !== "1") throw new Error("wrong");
