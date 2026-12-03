class Order {
    constructor(readonly price: number) {}
}

async function /*|*/totalLater(order: Order, qty: number): Promise<number> {
    await Promise.resolve();
    return order.price * qty;
}

async function main() {
    const order = new Order(5);
    const result = await totalLater(order, 3);
    if (result !== 15) throw new Error(String(result));
}

main();
