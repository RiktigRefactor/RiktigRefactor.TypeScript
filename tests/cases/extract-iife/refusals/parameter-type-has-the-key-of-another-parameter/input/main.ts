const key = Symbol("key");
const record = { [key]: "value" };

export function counter(source: typeof record) {
    return (key: any): string => {
        return /*[*/Object.getOwnPropertySymbols(source).length + String(key)/*]*/;
    };
}

if (counter(record)("a") !== "1a") throw new Error("counter");
