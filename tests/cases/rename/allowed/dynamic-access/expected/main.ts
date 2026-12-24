export {};

class Order {
    total = 1;
}

const order = new Order();
const untyped: any = { sum: 2 };
if (order.total + untyped.sum !== 3) throw new Error("wrong");
