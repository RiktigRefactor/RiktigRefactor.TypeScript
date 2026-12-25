import * as handlers from "./handlers.js";

const table: Record<string, () => string> = handlers;
const results = ["start", "stop"].map((name) => table[name]?.());
if (results.join() !== "started,stopped") throw new Error(results.join());
