class Order {
    constructor(readonly price: number) {}
}

function /*|*/doubled(order: Order): number {
    return order.price * 2;
}

const order = new Order(5);
if (doubled(order) !== 10) throw new Error("doubled");
