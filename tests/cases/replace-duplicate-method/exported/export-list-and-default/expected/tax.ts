function addTax(price: number) { return price * 2; }
export { addTax, addTax as withTax, addTax as taxed };
export default addTax;
