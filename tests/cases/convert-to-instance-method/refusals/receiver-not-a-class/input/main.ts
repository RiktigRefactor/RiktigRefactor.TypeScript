interface Priced {
    price: number;
}

function /*|*/total(order: Priced, qty: number): number {
    return order.price * qty;
}

if (total({ price: 5 }, 3) !== 15) throw new Error("total");
