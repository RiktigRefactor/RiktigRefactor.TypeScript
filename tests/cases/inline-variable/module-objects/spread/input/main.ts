const path: string = "./rates.js";
const rates = await import(path);
if (({ size: 0, ...rates }).cost !== 6 || JSON.stringify({ ...rates }) !== '{"cost":6,"rate":2}') throw new Error("wrong");
export {};
