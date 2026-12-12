export function read<T, K extends keyof T>(item: T, key: K): T[K] {
    const value = pick<T, K>(item, key);
    return value;
}

function pick<T, K extends keyof T>(item: T, key: K): T[K] {
    return item[key];
}

if (read({ a: 1, b: "x" }, "b") !== "x") throw new Error("read");
