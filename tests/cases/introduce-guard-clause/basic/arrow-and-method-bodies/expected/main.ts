export {};

class Counter {
    total = 0;
    add(amount: number) {
        if (!(amount > 0)) {
            return;
        }
        this.total += amount;
    }
}

const counter = new Counter();
const addTwice = (amount: number) => {
    counter.add(amount);
    counter.add(amount);
};
addTwice(3);
addTwice(-1);
if (counter.total !== 6) throw new Error(String(counter.total));
