function squares(limit: number) {
    const result: number[] = [];
    for (let n = 1; n <= limit; n++) {
        result.push(((n: number): number => n * n)(n));
    }
    for (const value of [10]) {
        result.push(value);
    }
    return result;
}

if (squares(3).join() !== "1,4,9,10") throw new Error("squares");
