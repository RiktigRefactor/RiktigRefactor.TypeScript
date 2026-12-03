class Order {
    constructor(readonly price: number) {}
}

function /*|*/count(order: Order): number {
    return arguments.length;
}

if (count(new Order(5)) !== 1) throw new Error("count");
