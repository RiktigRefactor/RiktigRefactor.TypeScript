class Mapper<T> {
    constructor(private readonly items: T[]) {}
    map<U>(convert: (item: T) => U): U[] {
        const result: U[] = [];
        Mapper.#converted<T, U>(this, result, convert);
        return result;
    }

    static #converted<T, U>(self: Mapper<T>, result: U[], convert: (item: T) => U): void {
        for (const item of self.items) {
            result.push(convert(item));
        }
    }
}

if (new Mapper([1, 2]).map((n) => "n" + n).join() !== "n1,n2") throw new Error("map");

export {};
