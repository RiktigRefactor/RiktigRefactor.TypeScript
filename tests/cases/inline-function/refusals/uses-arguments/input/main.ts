export {};

function howMany(ignored: number): number {
    return arguments.length;
}

function run(): number {
    return /*|*/howMany(0);
}

if (run() !== 1) throw new Error("run");
