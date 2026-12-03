class Order {
    constructor(readonly price: number) {}

    receipt(): string {
        return `total ${total(this, 2)}`;
    }
}

function /*|*/total(order: Order, qty: number): number {
    return order.price * qty;
}

if (new Order(5).receipt() !== "total 10") throw new Error("receipt");
