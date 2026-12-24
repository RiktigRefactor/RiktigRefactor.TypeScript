class Order {
    describe(): number {
        return total(this);
    }
}

function /*|*/total(order: Order): number {
    return 3;
}

const { describe } = new Order();
if (describe() !== 3) throw new Error("describe");
