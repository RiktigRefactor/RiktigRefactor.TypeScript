class Order {
    /*[*//** @internal *//*]*/
    total() {
        return 4;
    }
}
if (new Order().total() !== 4) throw new Error("wrong");
