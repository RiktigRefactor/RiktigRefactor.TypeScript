export {};

function describe(flag: boolean, a: number, b: number) {
    let total: number;
    if (flag) {
        total = a +
            b;
    } else {
        total = a -
            b;
    }
    return /*|*/total;
}

if (describe(true, 5, 3) !== 8 || describe(false, 5, 3) !== 2) throw new Error("wrong");
