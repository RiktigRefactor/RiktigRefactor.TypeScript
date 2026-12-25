export class Order {
    constructor(readonly price: number) {}

    total(qty: number) {
        return this.price * qty;
    }
}

const one = 1;
export { one };
export const local = new Order(2).total(3);
