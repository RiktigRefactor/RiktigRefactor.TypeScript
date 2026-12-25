import { total } from "../src/order.js";
import * as api from "../src/index.js";

if (total(2, 3) !== 6 || api.total(1, 1) !== 1) throw new Error("wrong");
