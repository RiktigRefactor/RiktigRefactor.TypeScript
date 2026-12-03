import { log } from "./trace.js";
import pricing, { triple } from "./pricing.js";

log.push("main");
if (triple(pricing.rate) !== 6) throw new Error(String(triple(pricing.rate)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
