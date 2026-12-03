import { log } from "./trace.js";

log.push("pricing");
import { owner } from "./main.js";

export const rate = 2;
export function ownerName(): string {
    return owner;
}
