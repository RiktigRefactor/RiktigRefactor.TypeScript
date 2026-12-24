import { Level, Tools } from "./tools.js";
import { Widget } from "./widget.js";
import { trace } from "./trace.js";
export type Kind = Tools;
function run() {
    return `${Level.High} ${Widget.id} ${Widget.setup()}`;
}
if (run() !== "3 widget set up" || trace.join() !== "") throw new Error(trace.join());
