import { Order, sum } from "./order.js";

export const receipt = () => sum(new Order(), 3);
