interface Digits {
    /*|*/minimumFractionDigits: number;
    maximumFractionDigits: number;
}

const digits: Digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const text = new Intl.NumberFormat("en", digits).format(1.5);
if (text !== "1.50") throw new Error(text);
