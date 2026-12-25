import { addTax, withTax } from "../src/order.js";

if (new Set([addTax, withTax]).size !== 2) throw new Error("wrong");
