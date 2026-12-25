export type Price = number;

export class Order {
    constructor(readonly price: number) {}
}

export function /*|*/total(order: Order, qty: number) {
    return order.price * qty;
}
