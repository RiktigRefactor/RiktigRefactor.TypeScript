function total(...values: number[]) {
    const count = (...items: number[]) => items.length;
    return /*[*/count(...values)/*]*/;
}

if (total(1, 2) !== 2) throw new Error("total");

export {};
