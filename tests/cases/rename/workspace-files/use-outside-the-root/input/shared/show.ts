import type { Order } from "../app/order.js";
export function show(value: Order) {
    return value.total;
}
