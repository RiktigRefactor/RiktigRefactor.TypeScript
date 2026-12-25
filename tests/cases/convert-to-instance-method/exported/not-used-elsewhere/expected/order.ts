export class Order {
    constructor(readonly price: number) {}

    total(qty: number) {
        return this.price * qty;
    }
}

export const local = new Order(2).total(3);
