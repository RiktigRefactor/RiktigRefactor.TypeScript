function total(price: number, qty: number, tax: number) {
    return /*[*/(price * qty) // before tax
        + tax/*]*/ + 1;
}

if (total(2, 3, 4) !== 11) throw new Error("total");
export {};
