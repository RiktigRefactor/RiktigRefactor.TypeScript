import { local, one } from "./order.js";
if (local + one !== 7) throw new Error("behavior changed");
