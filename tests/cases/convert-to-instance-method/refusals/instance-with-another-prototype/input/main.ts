export {};

class Order {
    price = 2;
}

function /*|*/total(order: Order, count: number) {
    return order.price * count;
}

const order = new Order();
Object.setPrototypeOf(order, null);
if (total(order, 3) !== 6) throw new Error("wrong");
