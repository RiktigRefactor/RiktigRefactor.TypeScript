export {};

function pick(flag: boolean) {
    let value = 0;
    if (flag) {
        return 1;
    } else {
        return 2;
    }
}

if (pick(true) !== 1 || pick(false) !== 2) throw new Error("wrong");
