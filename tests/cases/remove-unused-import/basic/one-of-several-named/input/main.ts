import { value, /*|*/other, default as greet } from "./lib";

const total = value + greet().length;
if (total !== 42) throw new Error(String(total));
