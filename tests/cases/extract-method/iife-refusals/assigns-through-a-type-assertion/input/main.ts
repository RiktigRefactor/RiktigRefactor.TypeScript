function next(start: number | undefined) {
    let count = start;
    const result = /*[*/(count! = 5)/*]*/ + 1;
    return result + (count ?? 0);
}

if (next(undefined) !== 11) throw new Error(String(next(undefined)));

export {};
