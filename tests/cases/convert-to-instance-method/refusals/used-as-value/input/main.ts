class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order): number {
    return order.price;
}

const orders = [new Order(5), new Order(7)];
if (orders.map(total).join() !== "5,7") throw new Error("total");
