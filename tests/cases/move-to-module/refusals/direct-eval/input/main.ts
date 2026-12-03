import { log } from "./trace.js";
import { rate } from "./pricing.js";

function /*|*/triple(value: number): number {
    return value * 3;
}


log.push("main");
if (eval("triple(2)") !== 6) throw new Error(String(eval("triple(2)")));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
