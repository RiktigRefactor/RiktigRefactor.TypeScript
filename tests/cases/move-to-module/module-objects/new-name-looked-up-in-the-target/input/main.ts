import "./order.js";

const path = "./pricing.js";
const pricing = await import(path);
if (pricing.total !== undefined) throw new Error("wrong");
