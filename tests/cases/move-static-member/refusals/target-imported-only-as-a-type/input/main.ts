import { Target } from "./target.js";
import { log } from "./log.js";

export class Source {
    static /*|*/amount(): number {
        return 1;
    }
}

export function use(target?: Target): number {
    return target === undefined ? Source.amount() : 0;
}

if (use() !== 1 || log.length !== 0) throw new Error("use");
