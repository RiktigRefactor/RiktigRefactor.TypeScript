import { seen } from "./caller.js";
import { Target } from "./target.js";

export function use(): number {
    return Source.amount();
}

export class Source {
    static /*|*/amount(): number {
        return 1;
    }
}

new Target();
if (seen() !== 1) throw new Error("use");
