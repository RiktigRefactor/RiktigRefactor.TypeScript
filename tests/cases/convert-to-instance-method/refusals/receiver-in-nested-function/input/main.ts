class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number): number {
    const price = function () {
        return order.price;
    };
    return price() * qty;
}

if (total(new Order(5), 3) !== 15) throw new Error("total");
