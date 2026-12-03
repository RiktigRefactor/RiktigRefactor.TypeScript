const TEN = 10;

const text = (TEN).toString(2);

if (text !== "1010") throw new Error(text);
export {};
