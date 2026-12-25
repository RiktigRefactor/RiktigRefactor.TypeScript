export class Order {
    constructor(readonly price: number) {}
}

export default function /*|*/total(order: Order, qty: number) {
    return order.price * qty;
}
