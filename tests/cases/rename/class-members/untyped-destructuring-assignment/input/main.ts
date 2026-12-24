interface Order {
    /*|*/total: number;
}
const order: Order = { total: 3 };
function totalOf(value: any) {
    let total = 0;
    ({ total } = value);
    return total;
}
if (totalOf(order) !== 3) throw new Error();
