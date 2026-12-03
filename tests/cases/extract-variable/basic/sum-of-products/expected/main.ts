function totalCost(price: number, qty: number, shipping: number) {
    const subtotal = price * qty;
    return subtotal + shipping;
}

if (totalCost(3, 4, 5) !== 17) throw new Error("totalCost");
export {};
