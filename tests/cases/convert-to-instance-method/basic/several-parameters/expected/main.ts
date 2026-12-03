class Order {
    constructor(readonly price: number) {}

    total(qty: number, discount: number): number {
        return this.price * qty - discount;
    }
}

const order = new Order(5);
const result = order.total(3, 1);
if (result !== 14) throw new Error(String(result));
