export {}

class Order {
    price = 2
}

function /*|*/total(order: Order, count: number) {
    return order.price * count
}

const names: any = ["a"]
let last = names
total(new Order, 2)
if (typeof last !== "object") throw new Error("wrong")
