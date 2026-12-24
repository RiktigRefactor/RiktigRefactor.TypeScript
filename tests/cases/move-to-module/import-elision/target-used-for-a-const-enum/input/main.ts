import { Level } from "./tools.js";
import { trace } from "./trace.js";
function /*|*/double(n: number) {
    return n * 2;
}
if (double(Level.High) !== 6 || trace.length > 0) throw new Error();
