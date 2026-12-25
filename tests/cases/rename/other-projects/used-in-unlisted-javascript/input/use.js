import { total } from "./dist/lib.js";

if (total(1, 2) !== 3) throw new Error("wrong");
