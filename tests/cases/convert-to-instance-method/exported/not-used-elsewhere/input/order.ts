export class Order {
    constructor(readonly price: number) {}
}

export function /*|*/total(order: Order, qty: number) {
    return order.price * qty;
}

export const local = total(new Order(2), 3);
