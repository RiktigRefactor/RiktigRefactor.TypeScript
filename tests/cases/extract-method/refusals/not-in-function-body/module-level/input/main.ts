const price = 3;
const qty = 4;
const total = /*[*/price * qty/*]*/;
if (total !== 12) throw new Error(String(total));

export {};
