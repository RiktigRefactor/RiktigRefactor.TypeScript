import * as order from "./order.js";

if (Object.keys(order).join() !== "total,start" && Object.keys(order).join() !== "start,total") throw new Error("wrong");
