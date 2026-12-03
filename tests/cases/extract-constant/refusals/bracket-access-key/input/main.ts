const o = { x: 1 };
const value = o[/*[*/"x"/*]*/];

if (value !== 1) throw new Error("value");
export {};
