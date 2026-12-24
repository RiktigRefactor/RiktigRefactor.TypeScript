class Order {
    qty = 2;
}

const name = ["to", "tal"].join("");

class Refund extends Order {
    [name](): number {
        return -1;
    }
}

function /*|*/total(order: Order): number {
    return order.qty;
}

if (total(new Refund()) !== 2) throw new Error("total");
