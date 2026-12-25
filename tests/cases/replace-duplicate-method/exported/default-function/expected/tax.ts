export { addTax as default };
function addTax(price: number) { return price * 2; }
export const local = addTax(1);
