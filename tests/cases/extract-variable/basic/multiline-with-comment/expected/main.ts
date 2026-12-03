function total(price: number, qty: number, tax: number) {
    const lineTotal = (price * qty) // before tax
        + tax;
    return lineTotal + 1;
}

if (total(2, 3, 4) !== 11) throw new Error("total");
export {};
