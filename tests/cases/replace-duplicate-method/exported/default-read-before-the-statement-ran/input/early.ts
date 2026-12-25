import withTax from "./order.js";

export let first: number | string;
try {
    first = withTax(4);
} catch {
    first = "not ready";
}
