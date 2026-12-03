export {};

interface QuoteLine {
    readonly qty?: number;
    readonly label?: string;
}

function line({ qty = 2, label = "x" }: QuoteLine): string {
    return label.repeat(qty);
}

if (line({ qty: 2 }) !== "xx" || line({ qty: 3, label: "y" }) !== "yyy") throw new Error(line({ qty: 2 }));
