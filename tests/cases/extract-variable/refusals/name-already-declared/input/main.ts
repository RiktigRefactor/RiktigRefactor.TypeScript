function compute(price: number, qty: number) {
    const total = 10;
    return /*[*/price * qty/*]*/ + total;
}

if (compute(2, 3) !== 16) throw new Error("compute");
export {};
