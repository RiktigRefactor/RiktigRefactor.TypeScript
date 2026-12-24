class Order {
    price = 2;
    /*|*/toJSON(): object {
        return { p: this.price };
    }
}

if (JSON.stringify(new Order()) !== '{"p":2}') throw new Error("order");
