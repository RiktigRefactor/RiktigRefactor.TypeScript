class Order {
    constructor(readonly price: number) {}
}

function /*|*/describe(order: Order, label: string): { order: Order; label: string } {
    return { order, label };
}

const order = new Order(5);
const description = describe(order, "first");
if (description.order !== order || description.label !== "first") throw new Error("describe");
