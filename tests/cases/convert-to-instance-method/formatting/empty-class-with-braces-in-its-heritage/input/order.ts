export class Base<T> { price = 2; }
export class Order extends Base<{ a: 1 }> {}

function /*|*/total(order: Order, qty: number) {
    return order.price * qty;
}

export const local = total(new Order(), 3);
