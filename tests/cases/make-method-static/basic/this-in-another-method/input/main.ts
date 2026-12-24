class Order {
    price = 2;
    /*|*/total(qty: number): number {
        return this.price * qty;
    }
    describe(): string {
        return "t=" + this.total(3);
    }
}

class Refund extends Order {}

const refund = new Refund();
if (refund.describe() !== "t=6" || refund.total(1) !== 2) throw new Error("order");
