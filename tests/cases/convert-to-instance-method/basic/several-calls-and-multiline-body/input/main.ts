class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number): number {
    if (qty < 0) {
        throw new Error("negative");
    }
    const subtotal = order.price * qty;
    return subtotal;
}

const first = new Order(5);
const second = new Order(7);
if (total(first, 2) + total(second, 1) !== 17) throw new Error("total");
