function heading() {
    const total = "Total: ";
    return total;
}

function price(quantity: number, each: number) {
    const total = quantity * each;
    return total + 1;
}

if (heading() + price(2, 3) !== "Total: 7") throw new Error("price");
