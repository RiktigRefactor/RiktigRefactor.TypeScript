export {};

const doubled = "hi" + "hi";

if (doubled !== "hihi" || "hi".length !== 2) throw new Error(doubled);
