const a = 1;
const b = 2;
const c = 3;

const sum = a + /*[*/b + c/*]*/;

if (sum !== 6) throw new Error("sum");
export {};
