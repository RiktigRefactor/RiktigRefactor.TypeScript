class Order {
    price = 2;
    static total(order: Order, qty: number): number {
        return order.price * qty;
    }
    describe(): string {
        return "t=" + Order.total(this, 3);
    }
}

class Refund extends Order {}

const refund = new Refund();
if (refund.describe() !== "t=6" || Order.total(refund, 1) !== 2) throw new Error("order");
