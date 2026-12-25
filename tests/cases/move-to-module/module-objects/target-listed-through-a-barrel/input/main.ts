import * as barrel from "./barrel.js";
import "./order.js";

if (JSON.stringify(barrel) !== '{"base":1}') throw new Error("wrong");
