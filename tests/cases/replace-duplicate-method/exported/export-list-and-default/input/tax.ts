function addTax(price: number) { return price * 2; }
function /*|*/withTax(price: number) { return price * 2; }
export { addTax, withTax, withTax as taxed };
export default withTax;
