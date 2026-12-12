const early = invoice(100, 0.25);

export function invoice(subtotal: number, rate: number) {
    const tax = /*[*/subtotal * rate/*]*/;
    return subtotal + tax;
}

if (early !== 125) throw new Error(String(early));
