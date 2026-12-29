class Order {
    /**
     * The total.
     *
     * In cents.
     */
    total() {
        return 4;
    }
}
if (new Order().total() !== 4) throw new Error("wrong");
