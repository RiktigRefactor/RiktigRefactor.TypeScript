import "./order.js";
import { first } from "./early.js";

if (first !== "not ready") throw new Error(String(first));
