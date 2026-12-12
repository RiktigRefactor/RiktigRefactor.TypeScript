export function duplicate<T extends { id: number }>(item: T): T[] {
    return pair<T>(item);
}

function pair<T extends { id: number }>(item: T): T[] {
    return [item, item] as T[];
}

const made = duplicate({ id: 1, name: "a" });
if (made.length !== 2 || made[1].name !== "a") throw new Error("duplicate");
