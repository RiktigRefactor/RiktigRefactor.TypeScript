class Order {
    constructor(readonly price: number) {}

    total(qty: number): number {
        return this.price * qty;
    }
}

const order = new Order(5);
if (order.total(3) !== 15) throw new Error("total");
