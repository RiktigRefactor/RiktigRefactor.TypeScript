interface Order {
    total: /* cents */ number;
}
const order: Order = { total: 4 };
if (order.total !== 4) throw new Error("wrong");
