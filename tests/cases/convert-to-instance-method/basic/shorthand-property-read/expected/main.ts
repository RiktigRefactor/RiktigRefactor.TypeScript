class Order {
    constructor(readonly price: number) {}

    describe(label: string): { order: Order; label: string } {
        return { order: this, label };
    }
}

const order = new Order(5);
const description = order.describe("first");
if (description.order !== order || description.label !== "first") throw new Error("describe");
