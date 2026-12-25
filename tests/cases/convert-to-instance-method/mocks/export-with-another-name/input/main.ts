import { mock } from "node:test";
import { Order } from "./order.js";

mock.module("./order.js", { namedExports: { Order, sum: () => 99 } });
const { receipt } = await import("./receipt.js");
if (receipt() !== 99) throw new Error(String(receipt()));
