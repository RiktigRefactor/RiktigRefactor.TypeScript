export {};

function /*|*/pick<T>(value: T, other: T): T { return value ?? other; }
if (pick(1, 2) !== 1) throw new Error("pick");
