export {};

class Order {
    price = 2;

    constructor(init: object = {}) {
        Object.assign(this, init);
    }
}

function /*|*/total(order: Order, count: number) {
    return order.price * count;
}

const order = new Order(JSON.parse('{"total": 5}'));
if (total(order, 3) !== 6) throw new Error("wrong");
