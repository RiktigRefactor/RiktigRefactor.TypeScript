function count(items: string[]) {
    return items.length;
}

const result = count(/*[*/[]/*]*/);

if (result !== 0) throw new Error("count");
export {};
