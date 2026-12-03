function totalCost(price: number, qty: number, shipping: number) {
    return /*[*/price * qty/*]*/ + shipping;
}

if (totalCost(3, 4, 5) !== 17) throw new Error("totalCost");
export {};
