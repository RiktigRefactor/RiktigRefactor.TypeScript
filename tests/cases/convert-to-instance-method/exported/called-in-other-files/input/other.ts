import { total as sum } from "./barrel.js";
import { Order } from "./order.js";
export const other = sum(new Order(5), 2);
