import { log } from "./trace.js";
import { factorial } from "./pricing.js";

log.push("main");
if (factorial(5) !== 120) throw new Error(String(factorial(5)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
