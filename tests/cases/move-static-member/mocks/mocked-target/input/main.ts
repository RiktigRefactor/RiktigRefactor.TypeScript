import { mock } from "node:test";
mock.module("./fees.js", { namedExports: { Fees: { flat: () => 100 } } });
const { price } = await import("./price.js");
if (price(1) !== 107) throw new Error();
