class Widget {
    static /*|*/setup() {
        return "set up";
    }
}
class Tools {
    static id = "tools";
}
interface Plugin {
    id: string;
    setup?(): string;
}
const plugin: Plugin = Tools;
if (plugin.setup !== undefined) throw new Error();
function run() {
    return Widget.setup();
}
if (run() !== "set up") throw new Error();
