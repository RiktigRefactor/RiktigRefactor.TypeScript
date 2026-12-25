export class Order {
    constructor(readonly price: number) {}

    total(qty: number) {
        return this.price * qty;
    }
}

