class Source {
}

interface Priced {
    price: number;
}

const rate = 2;
const use = (priced: Priced) => Target.amount() * priced.price * rate;

class Target {
    static amount(): number {
        return 1;
    }
}

if (use({ price: 3 }) !== 6) throw new Error("use");
new Target();
