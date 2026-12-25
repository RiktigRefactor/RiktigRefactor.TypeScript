const path: string = "./rates.js";
const text = await import(path).then((rates) => JSON.stringify(rates));
if (text !== '{"cost":6,"rate":2}') throw new Error("wrong");
export {};
