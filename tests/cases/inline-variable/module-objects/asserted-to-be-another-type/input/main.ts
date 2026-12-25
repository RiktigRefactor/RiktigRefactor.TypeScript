const path: string = "./rates.js";
const rates = (await import(path)) as { rate: number };
if (rates.rate !== 2) throw new Error("wrong");
export {};
