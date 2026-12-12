export function total(price: number, qty: number) {
    return computeTotal(price, qty);
}

function computeTotal(price: number, qty: number): number {
    return (price * qty);
}

if (total(2, 3) !== 6) throw new Error("total");
