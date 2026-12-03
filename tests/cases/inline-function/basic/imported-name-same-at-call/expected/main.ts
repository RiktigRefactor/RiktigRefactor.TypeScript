import { rate } from "./rates";

function withTax(net: number): number {
    return net * rate;
}

function run(): number {
    const net: number = 100;
    return (net * rate);
}

if (run() !== 125) throw new Error("run");
