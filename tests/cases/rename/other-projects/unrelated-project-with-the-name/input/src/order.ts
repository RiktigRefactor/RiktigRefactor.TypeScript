export function /*|*/total(price: number) {
    return price * 2;
}
if (total(1) !== 2) throw new Error("wrong");
