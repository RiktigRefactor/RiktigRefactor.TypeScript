class Order {
    constructor(readonly price: number) {}
}

// Multiplies the price.
function /*|*/total(order: Order, qty: number): number {
    return order.price * qty;
}

if (total(new Order(5), 3) !== 15) throw new Error("total");
