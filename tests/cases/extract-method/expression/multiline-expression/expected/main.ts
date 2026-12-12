export function label(name: string, count: number): string {
    if (count > 0) {
        return describe(name, count);
    }
    return name;
}

function describe(name: string, count: number): string {
    return [
        name,
        String(count),
    ].join(":");
}

if (label("a", 2) !== "a:2") throw new Error(label("a", 2));
