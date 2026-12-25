const path: string = "./rates.js";
const rates = await import(path);
let names = "";
for (const name in rates) names += name + " ";
if (names !== "cost rate ") throw new Error("wrong");
export {};
