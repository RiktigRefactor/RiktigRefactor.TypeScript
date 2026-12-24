class Order {
    price = 2;
    /*|*/total(qty: number): number {
        return this.price * qty;
    }
}

class Fake {
    price = 2;
    total(qty: number): number {
        return 99 + qty;
    }
}

const order: Order = new Fake();
if (order.total(1) !== 100) throw new Error("total");
