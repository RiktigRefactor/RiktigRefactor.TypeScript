import * as plugin from "./plugin.js";
interface Plugin {
    id: string;
    setup?(): string;
}
const load = (plugin: Plugin) => plugin.setup?.() ?? "none";
if (load(plugin) !== "set up") throw new Error();
