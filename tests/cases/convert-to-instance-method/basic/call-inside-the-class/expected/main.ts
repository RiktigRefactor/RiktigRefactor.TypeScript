class Order {
    constructor(readonly price: number) {}

    receipt(): string {
        return `total ${this.total(2)}`;
    }

    total(qty: number): number {
        return this.price * qty;
    }
}

if (new Order(5).receipt() !== "total 10") throw new Error("receipt");
