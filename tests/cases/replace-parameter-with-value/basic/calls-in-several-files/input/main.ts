import { wrap } from "./lib.js";
import { fromOther } from "./other.js";

if (wrap("<", "y") !== "<y") throw new Error(wrap("<", "y"));
if (fromOther !== "<x") throw new Error(fromOther);
