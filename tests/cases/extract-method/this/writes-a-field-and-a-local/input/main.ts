class Basket {
    total = 0;
    add(prices: number[]) {
        let count = 0;
        /*[*/for (const price of prices) {
            this.total += price;
            count++;
        }/*]*/
        return count;
    }
}

const basket = new Basket();
if (basket.add([1, 2, 3]) !== 3 || basket.total !== 6) throw new Error("add");

export {};
