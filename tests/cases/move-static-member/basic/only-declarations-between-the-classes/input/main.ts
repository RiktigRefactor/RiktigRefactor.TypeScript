class Source {
    static /*|*/amount(): number {
        return 1;
    }
}

interface Priced {
    price: number;
}

const rate = 2;
const use = (priced: Priced) => Source.amount() * priced.price * rate;

class Target {}

if (use({ price: 3 }) !== 6) throw new Error("use");
new Target();
