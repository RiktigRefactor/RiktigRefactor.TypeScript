class Order {
    /*|*/total(): number {
        return 1;
    }
    describe(): number {
        return this.total();
    }
}

const order = new Order();
Object.assign(order, { total: () => 5 });
if (order.describe() !== 5) throw new Error("describe");
