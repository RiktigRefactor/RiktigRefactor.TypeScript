class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number): number {
    order = new Order(1);
    return order.price * qty;
}

if (total(new Order(5), 3) !== 3) throw new Error("total");
