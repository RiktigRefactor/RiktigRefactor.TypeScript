import { log } from "./trace.js";
import { rate } from "./pricing.js";

function outer(): number {
    function /*|*/triple(value: number): number {
        return value * 3;
    }
    return triple(2);
}


log.push("main");
if (outer() !== 6) throw new Error(String(outer()));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
