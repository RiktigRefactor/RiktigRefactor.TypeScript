class Order {
    qty = 2;
    constructor() {
        return { qty: 3 } as Order;
    }
}

function /*|*/total(order: Order, price: number): number {
    return order.qty * price;
}

const order = new Order();
if (total(order, 10) !== 30) throw new Error("total");
