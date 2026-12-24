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

interface Described {
    describe(): number;
}

function throwsWithoutAnObject({ describe }: Described): boolean {
    try {
        describe();
        return false;
    } catch {
        return true;
    }
}

if (!throwsWithoutAnObject(new Order()) || log.length !== 0) throw new Error("describe");
