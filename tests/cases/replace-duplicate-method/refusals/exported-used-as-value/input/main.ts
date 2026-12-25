import { addTax, withTax } from "./tax.js";
if (new Set([addTax, withTax]).size !== 2) throw new Error("behavior changed");
