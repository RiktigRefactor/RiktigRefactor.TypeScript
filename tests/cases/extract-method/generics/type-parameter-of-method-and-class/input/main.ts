class Mapper<T> {
    constructor(private readonly items: T[]) {}
    map<U>(convert: (item: T) => U): U[] {
        const result: U[] = [];
        /*[*/for (const item of this.items) {
            result.push(convert(item));
        }/*]*/
        return result;
    }
}

if (new Mapper([1, 2]).map((n) => "n" + n).join() !== "n1,n2") throw new Error("map");

export {};
