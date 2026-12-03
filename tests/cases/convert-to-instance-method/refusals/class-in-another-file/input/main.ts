import { Order } from "./order";

function /*|*/total(order: Order, qty: number): number {
    return order.price * qty;
}

if (total(new Order(5), 3) !== 15) throw new Error("total");
