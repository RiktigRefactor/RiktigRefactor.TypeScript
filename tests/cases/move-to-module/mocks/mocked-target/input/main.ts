import { mock } from "node:test";
mock.module("./fees.js", { namedExports: { fee: () => 100 } });
const { price } = await import("./price.js");
if (price(1) !== 102) throw new Error();
