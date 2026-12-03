import { log } from "./trace.js";
import { rate } from "./pricing.js";

function /*|*/larger(first: number, second: number): number {
    return Math.max(first, second);
}


log.push("main");
if (larger(rate, 5) !== 5) throw new Error(String(larger(rate, 5)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
