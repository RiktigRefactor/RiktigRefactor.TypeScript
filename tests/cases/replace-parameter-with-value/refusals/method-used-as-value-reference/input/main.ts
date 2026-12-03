function add(a: number, /*|*/b: number) {
    return a + b;
}

const alias = add;
if (add(1, 2) !== 3 || alias(1, 2) !== 3) throw new Error("bad");
