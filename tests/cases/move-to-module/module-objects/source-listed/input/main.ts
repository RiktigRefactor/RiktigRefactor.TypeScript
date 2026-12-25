import * as order from "./order.js";
import { base } from "./pricing.js";

if (Object.keys(order).join() !== "start,total" || base !== 1) throw new Error("wrong");
