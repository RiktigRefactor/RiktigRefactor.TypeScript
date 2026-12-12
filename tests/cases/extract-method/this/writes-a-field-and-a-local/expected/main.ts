class Basket {
    total = 0;
    add(prices: number[]) {
        let count = 0;
        count = Basket.#addTo(this, prices, count);
        return count;
    }

    static #addTo(self: Basket, prices: number[], count: number): number {
        for (const price of prices) {
            self.total += price;
            count++;
        }
        return count;
    }
}

const basket = new Basket();
if (basket.add([1, 2, 3]) !== 3 || basket.total !== 6) throw new Error("add");

export {};
