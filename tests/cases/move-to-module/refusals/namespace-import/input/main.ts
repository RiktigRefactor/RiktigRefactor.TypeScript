import { log } from "./trace.js";
import * as pricing from "./pricing.js";

function /*|*/triple(value: number): number {
    return value * 3;
}

log.push("main");
if (triple(pricing.rate) !== 6) throw new Error(String(triple(pricing.rate)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
