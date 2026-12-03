import { log } from "./trace.js";

log.push("pricing");
export const rate = 2;

export function triple(value: number): number {
    return value * 3;
}
