const counter = { n: 1 };
function bump() {
    counter.n = 10;
    return 1;
}

const total = counter.n + /*[*/bump()/*]*/;

if (total !== 2) throw new Error("total " + total);
export {};
