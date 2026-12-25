import double, { local } from "./order.js";
if (double(1) + local !== 4) throw new Error("behavior changed");
