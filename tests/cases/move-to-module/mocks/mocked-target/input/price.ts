import { fee } from "./fees.js";
function /*|*/double(n: number) {
    return n * 2;
}
export const price = (n: number) => double(n) + fee();
