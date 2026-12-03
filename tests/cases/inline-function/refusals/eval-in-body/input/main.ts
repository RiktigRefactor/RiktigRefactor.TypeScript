export {};

function viaEval(source: string): number {
    return eval(source);
}

function run(): number {
    return /*|*/viaEval("1 + 1");
}

if (run() !== 2) throw new Error("run");
