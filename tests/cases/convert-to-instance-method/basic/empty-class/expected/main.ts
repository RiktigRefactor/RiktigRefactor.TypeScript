class Order {
    kind(suffix: string): string {
        return typeof this + suffix;
    }
}

if (new Order().kind("!") !== "object!") throw new Error("kind");
