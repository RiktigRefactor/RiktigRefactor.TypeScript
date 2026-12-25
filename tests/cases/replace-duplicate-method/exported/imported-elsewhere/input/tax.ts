export function addTax(price: number) { return price * 2; }
export function /*|*/withTax(price: number) { return price * 2; }
export const local = withTax(1);
