export {};

function describe(flag: boolean, a: number, b: number) {
    let total: number;
    if (flag) {
        return a +
            b;
    } else {
        return a -
            b;
    }
}

if (describe(true, 5, 3) !== 8 || describe(false, 5, 3) !== 2) throw new Error("wrong");
