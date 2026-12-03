import { add } from "./lib.js";

const f = add;
if (add(1, 2) !== 3 || f(1, 2) !== 3) throw new Error("bad");
