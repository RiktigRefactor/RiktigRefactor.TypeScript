import total, { Order } from "./order.js";

export const receipt = () => total(new Order(), 3);
