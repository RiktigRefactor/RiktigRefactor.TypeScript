import { mock } from "node:test";
mock.module("./rates.js", { namedExports: { rate: () => 100 } });
const { price } = await import("./price.js");
if (price(1) !== 101) throw new Error();
