export {};

function addTax(price: number) {
    return price * 1.25;
}

function /*|*/withTax(price: number) {
    return price * 1.25;
}

if (addTax(100) + withTax(200) !== 375) throw new Error("wrong total");
