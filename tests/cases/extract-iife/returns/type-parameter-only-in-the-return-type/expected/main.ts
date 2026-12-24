function nothing<T>(): T[] {
    return ((): T[] => {
        return [];
    })();
}

const none: number[] = nothing<number>();
if (none.length !== 0) throw new Error("nothing");

export {};
