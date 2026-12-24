export {};

class Order {
    /*|*/sum = 1;
}

const order = new Order();
const untyped: any = { sum: 2 };
if (order.sum + untyped.sum !== 3) throw new Error("wrong");
