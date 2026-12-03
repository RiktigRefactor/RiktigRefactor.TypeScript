import { log } from "./trace.js";
import { rate } from "./pricing.js";

const factor = 3;

function /*|*/triple(value: number): number {
    return value * factor;
}


log.push("main");
if (triple(rate) !== 6) throw new Error(String(triple(rate)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
