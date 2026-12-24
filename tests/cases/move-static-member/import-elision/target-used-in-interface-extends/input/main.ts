import { Tools } from "./tools.js";
import { Widget } from "./widget.js";
import { trace } from "./trace.js";
export interface More extends Tools {}
function run() {
    return `${Widget.id} ${Widget.setup()}`;
}
if (run() !== "widget set up" || trace.join() !== "") throw new Error(trace.join());
