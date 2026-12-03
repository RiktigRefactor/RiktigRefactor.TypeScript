const trace: string[] = [];

class Order {
    constructor(readonly price: number) {}
}

function /*|*/total(order: Order, qty: number): number {
    return qty;
}

function quantity() {
    trace.push("quantity");
    return 3;
}

if (total(undefined as unknown as Order, quantity()) !== 3 || trace.join() !== "quantity") throw new Error(trace.join());
