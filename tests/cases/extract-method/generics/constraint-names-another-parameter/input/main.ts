export function read<T, K extends keyof T>(item: T, key: K): T[K] {
    const value = /*[*/item[key]/*]*/;
    return value;
}

if (read({ a: 1, b: "x" }, "b") !== "x") throw new Error("read");
