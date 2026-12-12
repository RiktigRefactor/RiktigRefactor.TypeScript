import { Base } from "./base.js";

class Item extends Base {
    label(price: number, qty: number) {
        return this.describe() + /*[*/price * qty/*]*/;
    }
}

if (new Item().label(3, 4) !== "item12") throw new Error("label");
