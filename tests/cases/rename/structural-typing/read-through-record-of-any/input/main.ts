import type { Order } from "./order.js";
function show(entry: Record<string, any>) {
    const { total } = entry;
    return total;
}
const order: Order = { total: 1 };
if (show(order) !== 1) throw new Error();
