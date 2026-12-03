export {};

function run(flag: boolean) {
    /*|*/const copy = flag;
    if (copy) {
        return 1;
    }
    return 2;
}

if (run(true) !== 1) throw new Error("wrong");
