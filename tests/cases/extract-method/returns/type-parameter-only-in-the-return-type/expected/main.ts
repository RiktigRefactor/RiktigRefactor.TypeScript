function nothing<T>(): T[] {
    return extracted<T>();
}

function extracted<T>(): T[] {
    return [];
}

const none: number[] = nothing<number>();
if (none.length !== 0) throw new Error("nothing");

export {};
