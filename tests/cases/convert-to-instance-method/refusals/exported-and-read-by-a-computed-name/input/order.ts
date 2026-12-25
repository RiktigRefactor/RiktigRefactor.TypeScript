export class Order {
    price = 2;
}

export function /*|*/total(order: Order, count: number) {
    return order.price * count;
}
