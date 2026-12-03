export {};

const choose = (flag: boolean) => {
    let value: number;
    if (flag) {
        return 10;
    } else {
        return 20;
    }
};

if (choose(true) !== 10 || choose(false) !== 20) throw new Error("wrong");
