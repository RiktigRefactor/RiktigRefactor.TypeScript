import order = require("./order.js");
async function check() {
    const loaded = await import("./order.js");
    const passed = await import("./order.js").then((module) => module.withTax(3));
    if (loaded.withTax(1) + order.withTax(2) + passed !== 12) throw new Error("wrong");
}
void check();
