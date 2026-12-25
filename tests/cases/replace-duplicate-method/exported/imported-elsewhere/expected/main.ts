import { withTax as charge, local } from "./tax.js";
import { withTax, taxed } from "./barrel.js";
import * as tax from "./tax.js";
if (charge(1) + withTax(2) + taxed(3) + tax.withTax(4) + local !== 22) throw new Error("behavior changed");
async function checkLoaded() {
    if ((await import("./tax.js")).withTax(5) !== 10) throw new Error("behavior changed");
}
void checkLoaded();
