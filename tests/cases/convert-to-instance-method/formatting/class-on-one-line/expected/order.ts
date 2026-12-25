export class Order { price = 2;

    total(qty: number) {
        return this.price * qty;
    }
}

export const local = new Order().total(3);
