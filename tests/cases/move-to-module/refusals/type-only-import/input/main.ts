import { log } from "./trace.js";
import type { Rate } from "./pricing.js";

function /*|*/triple(value: number): number {
    return value * 3;
}

const rate: Rate = 2;
log.push("main");
if (triple(rate) !== 6) throw new Error(String(triple(rate)));
if (log.join() !== "main") throw new Error(String(log.join()));
