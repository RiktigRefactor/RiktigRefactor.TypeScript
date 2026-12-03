function compute(price: number, qty: number) {
    return /*[*/price * 2/*]*/ + qty;
}

if (compute(2, 3) !== 7) throw new Error("compute");
export {};
