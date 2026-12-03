import { /*|*/value } from "./lib";

const holder = { value };
const total = holder.value + 2;
if (total !== 42) throw new Error(String(total));
