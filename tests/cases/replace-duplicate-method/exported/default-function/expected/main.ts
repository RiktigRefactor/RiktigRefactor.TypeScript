import charge, { local } from "./tax.js";
if (charge(1) + local !== 4) throw new Error("behavior changed");
