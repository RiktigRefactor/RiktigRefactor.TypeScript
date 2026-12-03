export {};

function pick(flag: boolean) {
    let value = 0;
    if (flag) {
        value = 1;
    } else {
        /*|*/value = 2;
    }
    return value;
}

if (pick(true) !== 1 || pick(false) !== 2) throw new Error("wrong");
