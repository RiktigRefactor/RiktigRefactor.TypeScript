const readers: (() => string)[] = [];

function customerOf(order: { customer: string }) {
    /*[*/readers.push(() => customer);/*]*/
    var { customer } = order;
    return readers[0]();
}

if (customerOf({ customer: "Ada" }) !== "Ada") throw new Error(customerOf({ customer: "Ada" }));

export {};
