import { rate } from "./pricing.js";

export function /*|*/double(n: number) {
    return n * 2;
}

export const local = double(rate);
