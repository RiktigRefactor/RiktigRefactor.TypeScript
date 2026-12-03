import { other } from "./other";

function keepMe(n: number) {
    return n + 1;
}

if (keepMe(1) !== 2 || keepMe(2) !== 3 || other() !== 10) throw new Error("wrong");
