import { ready } from "./setup.js";
import { trace } from "./trace.js";
function start() {
    let /*|*/unused = ready;
}
start();
if (trace.join() !== "setup") throw new Error();
