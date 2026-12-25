export {};

class Order {
    price = 2;

    constructor(init: { price: number }) {
        Object.assign(this, init);
    }

    total(count: number) {
        return this.price * count;
    }
}

const order = new Order({ price: 5 });
if (order.total(3) !== 15) throw new Error("wrong");
