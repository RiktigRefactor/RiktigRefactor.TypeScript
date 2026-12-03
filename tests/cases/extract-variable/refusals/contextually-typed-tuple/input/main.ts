function swap(pair: [number, string]): [string, number] {
    return [pair[1], pair[0]];
}

const swapped = swap(/*[*/[1, "a"]/*]*/);

if (swapped.join() !== "a,1") throw new Error("swap");
export {};
