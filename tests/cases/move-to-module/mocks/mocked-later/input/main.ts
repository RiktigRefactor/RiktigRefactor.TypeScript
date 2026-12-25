import { mock } from "node:test";
import { cost } from "./order.js";

if (cost !== 2) throw new Error("wrong");
mock.module("./pricing.js", { namedExports: { base: 100 } });
const { seen } = await import("./late.js");
if (seen !== 100) throw new Error("wrong");
