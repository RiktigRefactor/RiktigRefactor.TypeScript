class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order): number {
    class Inner {
        price = order.price;
    }
    return new Inner().price;
}

if (total(new Order(5)) !== 5) throw new Error("total");
