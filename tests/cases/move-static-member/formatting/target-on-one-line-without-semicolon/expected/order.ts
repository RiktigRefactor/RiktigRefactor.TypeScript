import { Tax } from "./tax.js";

export class Order {
    static other = 1;
}

export const uses = () => Tax.k;
