import * as pricing from "./pricing.js";
import "./order.js";

if (Object.values(pricing).length !== 1) throw new Error("wrong");
