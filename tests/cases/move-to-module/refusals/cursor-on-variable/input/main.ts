import { log } from "./trace.js";
import { rate } from "./pricing.js";

const /*|*/triple = (value: number): number => value * 3;


log.push("main");
if (triple(2) !== 6) throw new Error(String(triple(2)));
if (log.join() !== "pricing,main") throw new Error(String(log.join()));
if (rate !== 2) throw new Error("rate");
