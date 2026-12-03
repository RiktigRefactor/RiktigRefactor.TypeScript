class Order {
    constructor(readonly price: number) {}

    doubled(): number {
        return this.price * 2;
    }
}

const order = new Order(5);
if (order.doubled() !== 10) throw new Error("doubled");
