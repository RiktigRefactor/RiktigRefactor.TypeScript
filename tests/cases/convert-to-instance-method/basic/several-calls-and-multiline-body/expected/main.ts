class Order {
    constructor(readonly price: number) {}

    total(qty: number): number {
        if (qty < 0) {
            throw new Error("negative");
        }
        const subtotal = this.price * qty;
        return subtotal;
    }
}

const first = new Order(5);
const second = new Order(7);
if (first.total(2) + second.total(1) !== 17) throw new Error("total");
