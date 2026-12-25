export class Order {
    price = 2;

    total(count: number) {
        return this.price * count;
    }
}

