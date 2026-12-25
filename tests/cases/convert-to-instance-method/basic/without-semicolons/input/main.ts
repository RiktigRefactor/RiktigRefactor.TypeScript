export {}

class Order {
    price = 2
}
const names: any = ["a"]
let last = names
function /*|*/total(order: Order, count: number) {
    return order.price * count
}
const sum = total(new Order(), 2)
if (typeof last !== "object" || sum !== 4) throw new Error("wrong")
