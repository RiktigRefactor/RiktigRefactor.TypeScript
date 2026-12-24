class Order {
    qty = 2;
}

class Box {
    qty = 3;
}

function /*|*/total(order: Order): number {
    return order.qty;
}

if (total(new Box()) !== 3) throw new Error("total");
