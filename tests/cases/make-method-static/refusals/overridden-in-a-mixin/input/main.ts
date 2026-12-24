class Order {
    /*|*/total(qty: number): number {
        return qty * 2;
    }
    describe(): string {
        return "t=" + this.total(3);
    }
}

type Constructor = new (...values: any[]) => object;

function Negated<Base extends Constructor>(base: Base) {
    return class extends base {
        total(qty: number): number {
            return -qty;
        }
    };
}

class Refund extends Negated(Order) {}

if (new Refund().describe() !== "t=-3") throw new Error("describe");
