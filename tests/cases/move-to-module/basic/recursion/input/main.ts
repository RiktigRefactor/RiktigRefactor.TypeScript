import { log } from "./trace.js";
import "./pricing.js";

function /*|*/factorial(value: number): number {
    if (value <= 1) return 1;
    return value * factorial(value - 1);
}

log.push("main");
if (factorial(5) !== 120) throw new Error(String(factorial(5)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
