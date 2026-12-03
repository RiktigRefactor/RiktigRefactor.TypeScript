import { log } from "./trace.js";

log.push("pricing");
export const rate = 2;

function triple(): string {
    return "three";
}
export const word = triple();
