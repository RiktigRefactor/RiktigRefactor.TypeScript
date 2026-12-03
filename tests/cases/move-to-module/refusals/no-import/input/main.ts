import { log } from "./trace.js";

function /*|*/triple(value: number): number {
    return value * 3;
}

log.push("main");
if (triple(2) !== 6) throw new Error(String(triple(2)));
if (log.join() !== "main") throw new Error(String(log.join()));
