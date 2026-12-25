import "./early.js";

export function addTax(price: number) {
    return price * 2;
}

function /*|*/withTax(price: number) {
    return price * 2;
}

export default withTax;
