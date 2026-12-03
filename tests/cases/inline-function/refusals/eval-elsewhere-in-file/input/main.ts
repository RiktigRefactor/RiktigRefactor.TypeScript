export {};

function four(ignored: number): number {
    return 4;
}

function other(source: string): unknown {
    return eval(source);
}

function run(): number {
    return /*|*/four(0);
}

if (run() !== 4 || other("2") !== 2) throw new Error("run");
