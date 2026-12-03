import { value, /*|*/other } from "./lib";

function add(other: number) {
    return value + other;
}
const total = add(2);
if (total !== 42) throw new Error(String(total));
