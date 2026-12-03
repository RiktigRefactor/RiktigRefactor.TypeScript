class Order {
    constructor(readonly price: number) {}

    total(qty: number): number {
        return this.price * qty;
    }
}

if (new Order(5).total(3) !== 15) throw new Error("total");
