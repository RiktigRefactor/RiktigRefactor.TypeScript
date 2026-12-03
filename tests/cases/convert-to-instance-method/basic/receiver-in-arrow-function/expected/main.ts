class Order {
    constructor(readonly price: number) {}

    totals(quantities: number[]): number[] {
        return quantities.map((qty) => this.price * qty);
    }
}

const order = new Order(5);
if (order.totals([1, 2]).join() !== "5,10") throw new Error("totals");
