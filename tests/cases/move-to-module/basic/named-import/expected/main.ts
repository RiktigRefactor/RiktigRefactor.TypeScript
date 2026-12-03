import { log } from "./trace.js";
import { rate, triple } from "./pricing.js";

log.push("main");
if (triple(rate) !== 6) throw new Error(String(triple(rate)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
