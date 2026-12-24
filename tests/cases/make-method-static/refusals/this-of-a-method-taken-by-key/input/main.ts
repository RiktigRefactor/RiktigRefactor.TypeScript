const log: string[] = [];

class Order {
    /*|*/total(qty: number): number {
        log.push("total");
        return qty;
    }
    describe(): number {
        return this.total(2);
    }
}

const key = "describe" as "describe" | "constructor";
const describe = new Order()[key] as () => number;
let thrown = false;
try {
    describe();
} catch {
    thrown = true;
}
if (!thrown || log.length !== 0) throw new Error("describe");
