export function sum(price: number) {
    return price * 2;
}
if (sum(1) !== 2) throw new Error("wrong");
