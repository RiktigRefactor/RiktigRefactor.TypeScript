import { seven } from "./order-test.js";
const order = {};
order.count = seven;
if (order.count !== 7) throw new Error();
if (order.missing) throw new Error();
