export function invoice(price: number, qty: number): number {
    const total = computeTotal(price, qty);
    return total;
}

function computeTotal(price: number, qty: number): number {
    return price * qty;
}

if (invoice(3, 4) !== 12) throw new Error(String(invoice(3, 4)));
