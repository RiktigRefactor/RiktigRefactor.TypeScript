import charge, { withTax, taxed } from "./tax.js";
if (charge(1) + withTax(2) + taxed(3) !== 12) throw new Error("behavior changed");
