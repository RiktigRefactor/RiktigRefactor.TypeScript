class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(qty: number, order: Order): number {
    return order.price * qty;
}

if (total(3, new Order(5)) !== 15) throw new Error("total");
