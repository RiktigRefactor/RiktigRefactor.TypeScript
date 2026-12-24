// @ts-nocheck
import { totalOf } from "./order.js";
const make = () => ({ total: 7 });
if (totalOf(make()) !== 7) throw new Error();
