import { sum } from "../src/order.js";
import * as api from "../src/index.js";

if (sum(2, 3) !== 6 || api.total(1, 1) !== 1) throw new Error("wrong");
