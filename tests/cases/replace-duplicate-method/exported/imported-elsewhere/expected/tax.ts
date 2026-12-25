export function addTax(price: number) { return price * 2; }
export { addTax as withTax };
export const local = addTax(1);
