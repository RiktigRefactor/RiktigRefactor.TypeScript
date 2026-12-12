export function invoice(price: number, qty: number) {
    return /*[*/price * qty/*]*/;
}

export function other() {
    const computeTotal = 5;
    return computeTotal;
}

if (invoice(3, 4) !== 12 || other() !== 5) throw new Error("invoice");
