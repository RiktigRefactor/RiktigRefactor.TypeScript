class Order {
    constructor(readonly price: number) {}
}

const order = new Order(5);

function /*|*/describe(order: Order, label: string) {
    return { order, label };
}

const description = JSON.stringify(describe(new Order(7), "first"));
if (description !== '{"order":{"price":7},"label":"first"}') throw new Error(description);
