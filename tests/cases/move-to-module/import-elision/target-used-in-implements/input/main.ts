import { Tools } from "./tools.js";
import { trace } from "./trace.js";
class Mine implements Tools {
    id = 2;
}
function /*|*/double(n: number) {
    return n * 2;
}
if (double(new Mine().id) !== 4 || trace.length > 0) throw new Error();
