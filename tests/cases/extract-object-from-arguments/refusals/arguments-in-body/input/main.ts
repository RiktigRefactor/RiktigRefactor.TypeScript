export {};

function /*|*/count(a: number, b: number) { return arguments.length; }
if (count(1, 2) !== 2) throw new Error("count");
