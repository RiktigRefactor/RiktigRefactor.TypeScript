const path: string = "./rates.js";
const rates = await import(path);
const { cost } = rates;
const again = await import(path).then((module) => module.cost);
if (cost !== 6 || rates["cost"] !== 6 || again !== 6) throw new Error("wrong");
export {};
