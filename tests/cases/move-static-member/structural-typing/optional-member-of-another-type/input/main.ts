import { Widget } from "./widget.js";
import { Tools } from "./tools.js";
interface Plugin {
    id: string;
    setup?(): string;
}
const plugins: Plugin[] = [Widget, Tools];
const results = plugins.map((plugin) => `${plugin.id} ${plugin.setup?.()}`);
if (results.join() !== "widget set up,tools undefined") throw new Error();
