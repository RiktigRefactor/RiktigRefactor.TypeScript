interface Plugin {
    id: string;
    setup?(): string;
}
const load = (plugin: Plugin) => plugin.setup?.() ?? "none";
if (load(await import("./plugin.js")) !== "set up") throw new Error();
