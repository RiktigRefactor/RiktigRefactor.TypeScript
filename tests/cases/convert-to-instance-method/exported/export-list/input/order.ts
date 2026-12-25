export class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number) {
    return order.price * qty;
}

const one = 1;
export { total, one, total as sum };
export const local = total(new Order(2), 3);
