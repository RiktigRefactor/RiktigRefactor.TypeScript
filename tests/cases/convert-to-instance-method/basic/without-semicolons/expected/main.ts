export {}

class Order {
    price = 2

    total(count: number) {
        return this.price * count
    }
}
const names: any = ["a"]
let last = names
const sum = new Order().total(2)
if (typeof last !== "object" || sum !== 4) throw new Error("wrong")
