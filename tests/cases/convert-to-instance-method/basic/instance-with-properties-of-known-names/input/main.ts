export {};

class Order {
    price = 2;

    constructor(init: { price: number }) {
        Object.assign(this, init);
    }
}

function /*|*/total(order: Order, count: number) {
    return order.price * count;
}

const order = new Order({ price: 5 });
if (total(order, 3) !== 15) throw new Error("wrong");
