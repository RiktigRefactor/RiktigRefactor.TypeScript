import { value } from "./lib";

const holder = { other: 2 };
const total = value + holder.other;
if (total !== 42) throw new Error(String(total));
