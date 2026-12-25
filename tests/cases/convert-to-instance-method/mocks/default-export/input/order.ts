export class Order {
    price = 2;
}

export default function /*|*/total(order: Order, count: number) {
    return order.price * count;
}
