import * as tax from "./tax.js";
if (new Set(Object.values(tax)).size !== 2) throw new Error("behavior changed");
