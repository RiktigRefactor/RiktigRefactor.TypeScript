import { log } from "./trace.js";

log.push("pricing");
export default { rate: 2 };
export const shipping = 1;

export function triple(value: number): number {
    return value * 3;
}
