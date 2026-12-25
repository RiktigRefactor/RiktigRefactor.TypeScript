import { Order } from "./order.js";
import { Tax } from "./tax.js";
function check() {
    if (Order.double(2) !== 4 || Tax.k !== Order.other) throw new Error("behavior changed");
}
check();
