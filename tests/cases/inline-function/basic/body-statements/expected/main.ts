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
        const price: number = 5;
        const count: number = 3;
        const subtotal = price * count;
        let label = "total";
        label = label + "!";
        trace.push(label);
        const text = (label + subtotal);
        return text;
    }
    return describe(1, 1);
}

trace.push("start");
if (run() !== "total!15" || trace.join() !== "start,total!") throw new Error(trace.join());
