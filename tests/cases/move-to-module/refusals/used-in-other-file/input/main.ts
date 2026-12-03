import { log } from "./trace.js";
import { rate } from "./pricing.js";
import { tripled } from "./other.js";

function /*|*/triple(value: number): number {
    return value * 3;
}
export { triple };

log.push("main");
if (tripled() !== 6) throw new Error(String(tripled()));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
