class Order {
    constructor(readonly price: number) {}

    describe(label: string) {
        return { order: this, label };
    }
}

const order = new Order(5);

const description = JSON.stringify(new Order(7).describe("first"));
if (description !== '{"order":{"price":7},"label":"first"}') throw new Error(description);
