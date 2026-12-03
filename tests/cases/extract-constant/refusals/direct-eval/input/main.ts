const value = /*[*/1/*]*/;
const viaEval = eval("value + 1");

if (viaEval !== 2) throw new Error("eval");
export {};
