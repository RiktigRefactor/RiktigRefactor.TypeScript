export {};

const twice = (value: number) => value * 2;

if (twice(/*[*/3 + 4/*]*/) !== 14) throw new Error("twice");
