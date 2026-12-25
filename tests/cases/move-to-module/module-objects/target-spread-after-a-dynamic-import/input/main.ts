import "./order.js";

const path = "./pricing.js";
const pricing = await import(path);
if (Object.keys({ ...pricing }).length !== 1) throw new Error("wrong");
