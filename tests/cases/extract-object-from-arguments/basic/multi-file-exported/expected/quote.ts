export interface QuoteLine {
    readonly price: number;
    readonly qty?: number;
}

export function quote(sku: string, { price, qty = 1 }: QuoteLine): string {
    return sku + (price * qty);
}
