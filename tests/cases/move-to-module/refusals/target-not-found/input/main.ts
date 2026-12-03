import { log } from "./trace.js";
import { rate } from "./pricing.js";

function /*|*/triple(value: number): number {
    return value * 3;
}


log.push("main");
if (triple(rate) !== 6) throw new Error(String(triple(rate)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
