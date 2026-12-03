import { quote } from "./quote.js";

const price = 7;
if (quote("a", { price }) !== "a7") throw new Error("default");
if (quote("b", { price, qty: 2 }) !== "b14") throw new Error("both");
