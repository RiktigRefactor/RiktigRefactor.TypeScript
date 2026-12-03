class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(this: { factor: number }, order: Order): number {
    return order.price * this.factor;
}

if (total.call({ factor: 2 }, new Order(5)) !== 10) throw new Error("total");
