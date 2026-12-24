import { result } from "./caller.js";
import { unit } from "./target.js";

function /*|*/base() {
    return 10;
}

export function price() {
    return base() * 2;
}

if (result * unit !== 20) throw new Error("result");
