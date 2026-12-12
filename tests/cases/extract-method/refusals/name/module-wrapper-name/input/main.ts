export function invoice(price: number, qty: number) {
    return /*[*/price * qty/*]*/;
}

if (invoice(3, 4) !== 12) throw new Error("invoice");
