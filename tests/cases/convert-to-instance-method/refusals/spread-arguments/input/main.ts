class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number): number {
    return order.price * qty;
}

const args: [Order, number] = [new Order(5), 3];
if (total(...args) !== 15) throw new Error("total");
