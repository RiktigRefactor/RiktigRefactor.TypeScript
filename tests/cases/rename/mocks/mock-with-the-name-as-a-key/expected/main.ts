import { mock } from "node:test";
import { charge } from "./rates.js";

if (charge() !== 2) throw new Error("wrong");
mock.module("./rates.js", { namedExports: { rate: () => 100, fee: () => 200 } });
const { price } = await import("./price.js");
if (price(1) !== 101) throw new Error("wrong");
