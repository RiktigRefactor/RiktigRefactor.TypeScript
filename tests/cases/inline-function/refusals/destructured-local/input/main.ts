export {};

function firstOf(pair: [number, number]): number {
    const [head] = pair;
    return head;
}

function run(): number {
    return /*|*/firstOf([7, 8]);
}

if (run() !== 7) throw new Error("run");
