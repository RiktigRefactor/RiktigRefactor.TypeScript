import { mock } from "node:test";

mock.module("./config.js", { defaultExport: 5, namedExports: { attempts: 6 } });
const path = "./config.js";
const loaded = await import(path);
if (Object.values(loaded).join() !== "6,5") throw new Error(Object.values(loaded).join());
