function process(values: number[]) {
    const results: number[] = [];
    for (const value of values) {
        if (value > 1) {
            results.push(/*[*/value * 2/*]*/);
        }
    }
    return results;
}

if (process([1, 2, 3]).join() !== "4,6") throw new Error("process");
export {};
