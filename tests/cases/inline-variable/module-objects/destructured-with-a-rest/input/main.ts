const path: string = "./rates.js";
const rates = await import(path);
const { cost, ...others } = rates;
if (cost !== 6 || Object.keys(others).length !== 1) throw new Error("wrong");
export {};
