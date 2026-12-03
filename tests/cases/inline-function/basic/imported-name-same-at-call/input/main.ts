import { rate } from "./rates";

function withTax(net: number): number {
    return net * rate;
}

function run(): number {
    return /*|*/withTax(100);
}

if (run() !== 125) throw new Error("run");
