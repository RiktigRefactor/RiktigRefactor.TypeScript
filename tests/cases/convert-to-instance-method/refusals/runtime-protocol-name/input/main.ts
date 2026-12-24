class Order {
    qty = 2;
}

function /*|*/toString(order: Order): string {
    return "Order " + order.qty;
}

const order = new Order();
if (`${order}` !== "[object Object]" || toString(order) !== "Order 2") throw new Error("order");
