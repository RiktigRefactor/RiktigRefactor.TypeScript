const path = "./rates.js";
if (Object.entries(await import(path)).join() !== "cost,6,rate,2") throw new Error("wrong");
export {};
