import { log } from "./trace.js";

log.push("pricing");

export function triple(value: number): number {
    return value * 3;
}
