export {};

const trace: string[] = [];

function describe(price: number, count: number): string {
    const subtotal = price * count;
    let label = "total";
    label = label + "!";
    trace.push(label);
    return label + subtotal;
}

function run(): string {
    if (trace.length > 0) {
        const text = /*|*/describe(5, 3);
        return text;
    }
    return describe(1, 1);
}

trace.push("start");
if (run() !== "total!15" || trace.join() !== "start,total!") throw new Error(trace.join());
