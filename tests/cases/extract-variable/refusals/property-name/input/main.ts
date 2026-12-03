const point = { x: 1 };

const value = point./*[*/x/*]*/;

if (value !== 1) throw new Error("x");
export {};
