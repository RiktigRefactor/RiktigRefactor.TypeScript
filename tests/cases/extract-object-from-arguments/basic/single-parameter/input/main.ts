export {};

function /*|*/double(value: number): number {
    return value * 2;
}

if (double(4) !== 8) throw new Error("single");
