import { log } from "./trace.js";
import pricing, { shipping } from "./pricing.js";

function /*|*/triple(value: number): number {
    return value * 3;
}

log.push("main");
if (triple(pricing.rate + shipping) !== 9) throw new Error(String(triple(pricing.rate + shipping)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
