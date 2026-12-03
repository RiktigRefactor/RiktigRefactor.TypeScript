class Order {
    constructor(readonly price: number) {}
}

function /*|*/totals(order: Order, quantities: number[]): number[] {
    return quantities.map((qty) => order.price * qty);
}

const order = new Order(5);
if (totals(order, [1, 2]).join() !== "5,10") throw new Error("totals");
