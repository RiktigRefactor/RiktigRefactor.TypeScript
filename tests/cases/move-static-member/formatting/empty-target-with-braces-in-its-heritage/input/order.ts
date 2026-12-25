import { Tax } from "./tax.js";

export class Order {
    static other = 1;
    static /*|*/double(n: number) {
        return n * 2;
    }
}

export const uses = () => Tax.k;
