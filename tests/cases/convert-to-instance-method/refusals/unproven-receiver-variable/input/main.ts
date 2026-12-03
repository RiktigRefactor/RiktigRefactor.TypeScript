class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order): number {
    return order.price;
}

function run(order: Order) {
    return total(order);
}

if (run(new Order(5)) !== 5) throw new Error("total");
