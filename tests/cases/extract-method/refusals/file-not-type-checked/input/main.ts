// @ts-nocheck
export function total(price: number, qty: number) {
    return /*[*/price * qty/*]*/;
}

if (total(2, 3) !== 6) throw new Error("total");
