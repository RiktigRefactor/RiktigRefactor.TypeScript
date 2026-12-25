export {};

class Order {
    price = 2;
}

function /*|*/total(order: Order, count: number) {
    return order.price * count;
}

const order = new Order();
if ("total" in order || total(order, 3) !== 6) throw new Error("wrong");
