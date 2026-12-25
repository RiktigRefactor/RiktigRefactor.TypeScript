export class Order { price = 2; }

function /*|*/total(order: Order, qty: number) {
    return order.price * qty;
}

export const local = total(new Order(), 3);
