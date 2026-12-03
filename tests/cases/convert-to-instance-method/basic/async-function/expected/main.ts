class Order {
    constructor(readonly price: number) {}

    async totalLater(qty: number): Promise<number> {
        await Promise.resolve();
        return this.price * qty;
    }
}

async function main() {
    const order = new Order(5);
    const result = await order.totalLater(3);
    if (result !== 15) throw new Error(String(result));
}

main();
