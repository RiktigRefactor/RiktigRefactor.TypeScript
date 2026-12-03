export {};

const /*|*/greeting = "hi";

const doubled = greeting + greeting;

if (doubled !== "hihi" || greeting.length !== 2) throw new Error(doubled);
