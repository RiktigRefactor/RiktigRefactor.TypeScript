export function /*|*/quote(sku: string, price: number, qty = 1): string {
    return sku + (price * qty);
}
