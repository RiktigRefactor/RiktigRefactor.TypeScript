const path: string = "./rates.js";
const rates = await import(path);
const sizeOf = (object: object) => Reflect.ownKeys(object).length;
if (sizeOf(rates) !== 3) throw new Error("wrong");
export {};
