class Order {
    constructor(readonly price: number) {}
}

const totals = { total: 1 };

function /*|*/total(order: Order, qty: number): number {
    return order.price * qty + totals.total - 1;
}

if (total(new Order(5), 3) !== 15) throw new Error("total");
