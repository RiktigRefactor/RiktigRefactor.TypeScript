export function invoice(price: number, qty: number): number {
    const total = /*[*/price * qty/*]*/;
    return total;
}

if (invoice(3, 4) !== 12) throw new Error(String(invoice(3, 4)));
