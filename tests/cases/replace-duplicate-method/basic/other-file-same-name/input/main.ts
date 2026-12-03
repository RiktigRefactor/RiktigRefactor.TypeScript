import { other } from "./other";

function keepMe(n: number) {
    return n + 1;
}

function /*|*/dup(n: number) {
    return n + 1;
}

if (dup(1) !== 2 || keepMe(2) !== 3 || other() !== 10) throw new Error("wrong");
