import { twice, local } from "./order.js";
if (twice(1) + local !== 4) throw new Error("behavior changed");
