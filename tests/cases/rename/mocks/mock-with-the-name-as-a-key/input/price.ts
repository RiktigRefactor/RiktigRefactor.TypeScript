import { rate } from "./rates.js";

export const price = (amount: number) => amount + rate();
