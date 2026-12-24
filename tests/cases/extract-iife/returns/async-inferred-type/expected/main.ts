async function double(value: number) {
    return ((value: number): number | undefined | PromiseLike<number | undefined> => {
        if (value < 0) return undefined;
        return value * 2;
    })(value);
}

async function main() {
    const result: number | undefined = await double(2);
    if (result !== 4) throw new Error("double");
}

void main();

export {};
