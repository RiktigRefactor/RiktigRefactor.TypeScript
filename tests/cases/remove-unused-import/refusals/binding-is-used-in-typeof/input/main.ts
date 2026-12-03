import { /*|*/value } from "./lib";

const copy: typeof value = 40;
const total = copy + 2;
if (total !== 42) throw new Error(String(total));
