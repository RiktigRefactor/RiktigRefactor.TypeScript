function find(names: string[], wanted: string): string | null {
    for (const name of names) if (name === wanted) return name;
    return /*[*/null/*]*/;
}

if (find(["a"], "b") !== null) throw new Error("find");

export {};
