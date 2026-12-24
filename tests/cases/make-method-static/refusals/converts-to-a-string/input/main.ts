class Order {
    price = 2;
    /*|*/toString(): string {
        return "Order(" + this.price + ")";
    }
}

const order = new Order();
if (`${order}` !== "Order(2)" || order.toString() !== "Order(2)") throw new Error("order");
