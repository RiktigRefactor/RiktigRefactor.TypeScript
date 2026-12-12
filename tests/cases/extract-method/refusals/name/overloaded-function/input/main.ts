function format(value: number): string;
function format(value: string): string;
function format(value: number | string): string {
    return `<${value}>`;
}

export function invoice(price: number, qty: number) {
    return format(/*[*/price * qty/*]*/);
}

if (invoice(3, 4) !== "<12>") throw new Error("invoice");
