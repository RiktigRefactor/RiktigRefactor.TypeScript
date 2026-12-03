import { log } from "./trace.js";
import { triple } from "./pricing.js";

log.push("main");
if (triple(2) !== 6) throw new Error(String(triple(2)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
