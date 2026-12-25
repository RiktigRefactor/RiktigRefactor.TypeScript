import { start } from "./order.js";
import { early } from "./pricing.js";

if (start !== 1 || early !== 4) throw new Error(String(early));
