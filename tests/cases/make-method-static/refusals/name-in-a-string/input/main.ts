export {};

class Order {
    /*|*/total(qty: number) {
        return qty;
    }
}

const order = new Order();
if (!("total" in order) || order.total(1) !== 1) throw new Error("total");
