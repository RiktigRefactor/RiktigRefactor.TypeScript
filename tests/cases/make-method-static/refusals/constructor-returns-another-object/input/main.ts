class Fake {
    price = 2;
    total(qty: number): number {
        return 99 + qty;
    }
}

class Order {
    price = 2;
    constructor() {
        return new Fake() as Order;
    }
    /*|*/total(qty: number): number {
        return this.price * qty;
    }
}

if (new Order().total(1) !== 100) throw new Error("total");
