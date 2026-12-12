function total(values: number[]) {
    return values.length;
}

export function invoice(price: number, qty: number) {
    return /*[*/price * qty/*]*/ + total([price]);
}

if (invoice(3, 4) !== 13) throw new Error("invoice");
