export {};

const choose = (flag: boolean) => {
    let value: number;
    if (flag) {
        value = 10;
    } else {
        value = 20;
    }
    return /*|*/value;
};

if (choose(true) !== 10 || choose(false) !== 20) throw new Error("wrong");
