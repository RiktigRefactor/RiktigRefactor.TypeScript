import { double as two, local } from "./order.js";
import { double, twice } from "./barrel.js";
import * as order from "./order.js";
if (two(1) + double(2) + twice(3) + order.double(4) + local !== 24) throw new Error("behavior changed");
if (Object.keys(order).sort().join() !== "double,local") throw new Error("behavior changed");
async function checkLoaded() {
    const loaded = await import("./order.js");
    if (loaded.double(5) !== 10) throw new Error("behavior changed");
}
void checkLoaded();
