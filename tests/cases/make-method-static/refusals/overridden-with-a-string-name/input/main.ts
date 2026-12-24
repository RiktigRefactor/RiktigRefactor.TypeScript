class Order {
    /*|*/total(): number {
        return 2;
    }
    describe(): string {
        return "t=" + this.total();
    }
}

class Refund extends Order {
    ["total"](): number {
        return -2;
    }
}

if (new Refund().describe() !== "t=-2") throw new Error("describe");
