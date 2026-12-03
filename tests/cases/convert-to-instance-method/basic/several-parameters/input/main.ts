class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number, discount: number): number {
    return order.price * qty - discount;
}

const order = new Order(5);
const result = total(order, 3, 1);
if (result !== 14) throw new Error(String(result));
