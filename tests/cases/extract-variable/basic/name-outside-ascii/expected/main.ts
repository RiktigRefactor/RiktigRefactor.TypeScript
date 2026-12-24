export {};

const twice = (value: number) => value * 2;

const größe = 3 + 4;
if (twice(größe) !== 14) throw new Error("twice");
