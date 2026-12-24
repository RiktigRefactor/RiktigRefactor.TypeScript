import { Tools } from "./tools.js";
import { Level, Widget } from "./widget.js";
import { trace } from "./trace.js";
function run() {
    return `${Level.High} ${Tools.id} ${Widget.setup()}`;
}
if (run() !== "3 tools set up" || trace.join() !== "widget") throw new Error(trace.join());
