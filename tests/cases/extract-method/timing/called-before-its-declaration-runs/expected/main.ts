const early = invoice(100, 0.25);

export function invoice(subtotal: number, rate: number) {
    const tax = computeTax(subtotal, rate);
    return subtotal + tax;
}

function computeTax(subtotal: number, rate: number): number {
    return subtotal * rate;
}

if (early !== 125) throw new Error(String(early));
