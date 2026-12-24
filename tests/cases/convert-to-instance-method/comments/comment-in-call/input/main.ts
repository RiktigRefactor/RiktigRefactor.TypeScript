class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number): number {
    return order.price * qty;
}

if (total(new Order(5), /* quantity */ 3) !== 15) throw new Error("total");
