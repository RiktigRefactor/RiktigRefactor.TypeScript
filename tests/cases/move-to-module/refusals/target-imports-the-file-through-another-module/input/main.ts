import { seen } from "./target.js";

function /*|*/base() {
    return 10;
}

export function price() {
    return base() * 2;
}

if (seen() !== 20) throw new Error("seen");
