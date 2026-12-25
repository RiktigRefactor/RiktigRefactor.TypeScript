export class Base<T> { price = 2; }
export class Order extends Base<{ a: 1 }> {
    total(qty: number) {
        return this.price * qty;
    }
}

export const local = new Order().total(3);
