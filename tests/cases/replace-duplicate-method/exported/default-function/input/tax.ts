export default function /*|*/withTax(price: number) { return price * 2; }
function addTax(price: number) { return price * 2; }
export const local = addTax(1);
