import { base } from "./pricing.js";

export const start = base;

function /*|*/double(price: number) {
    return price * 2;
}

export const cost = double(start);
