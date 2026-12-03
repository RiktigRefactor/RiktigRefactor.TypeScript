import { log } from "./trace.js";
import { rate } from "./pricing.js";

export function /*|*/triple(value: number): number {
    return value * 3;
}


log.push("main");
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
