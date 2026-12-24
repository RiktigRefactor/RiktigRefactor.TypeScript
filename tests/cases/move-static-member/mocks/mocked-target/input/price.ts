import { Tax } from "./tax.js";
import { Fees } from "./fees.js";
export const price = (amount: number) => amount + Tax.rate() + Tax.other() + Fees.flat();
