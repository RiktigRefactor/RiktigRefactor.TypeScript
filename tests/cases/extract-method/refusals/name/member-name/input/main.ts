export function invoice(order: { total: number }, qty: number) {
    return /*[*/qty * 2/*]*/ + order.total;
}

if (invoice({ total: 1 }, 4) !== 9) throw new Error("invoice");
