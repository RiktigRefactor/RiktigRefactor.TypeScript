export {};

function first() {
    const log: string[] = [];
    {
        using file = { [Symbol.dispose]: () => log.push("closed") };
    }
    return log.length;
}

function /*|*/second() {
    const log: string[] = [];
    {
        const file = { [Symbol.dispose]: () => log.push("closed") };
    }
    return log.length;
}

if (first() !== 1 || second() !== 0) throw new Error("wrong");
