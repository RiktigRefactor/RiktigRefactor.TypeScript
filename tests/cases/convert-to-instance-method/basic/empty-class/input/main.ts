class Order {}

function /*|*/kind(order: Order, suffix: string): string {
    return typeof order + suffix;
}

if (kind(new Order(), "!") !== "object!") throw new Error("kind");
