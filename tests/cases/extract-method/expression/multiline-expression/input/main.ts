export function label(name: string, count: number): string {
    if (count > 0) {
        return /*[*/[
            name,
            String(count),
        ].join(":")/*]*/;
    }
    return name;
}

if (label("a", 2) !== "a:2") throw new Error(label("a", 2));
