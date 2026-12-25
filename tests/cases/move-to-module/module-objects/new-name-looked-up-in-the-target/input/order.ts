import { base } from "./pricing.js";

export const start = base;

export function /*|*/total(price: number) {
    return price * 2;
}
