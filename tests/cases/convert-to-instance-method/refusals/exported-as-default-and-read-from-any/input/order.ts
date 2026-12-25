export class Order {
    price = 2;
}

function /*|*/total(order: Order, count: number) {
    return order.price * count;
}

export { total as default };
