const one = 1;
const sum = one + +one;
if (sum !== 2) throw new Error("wrong");
