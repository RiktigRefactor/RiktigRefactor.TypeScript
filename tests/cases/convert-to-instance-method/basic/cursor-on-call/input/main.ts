class Order {
    constructor(readonly price: number) {}
}

function total(order: Order, qty: number): number {
    return order.price * qty;
}

const order = new Order(5);
if (/*|*/total(order, 3) !== 15) throw new Error("total");
