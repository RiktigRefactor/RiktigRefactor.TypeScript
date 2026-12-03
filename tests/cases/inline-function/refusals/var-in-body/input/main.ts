export {};

function viaVar(input: number): number {
    var doubled = input * 2;
    return doubled;
}

function run(): number {
    return /*|*/viaVar(2);
}

if (run() !== 4) throw new Error("run");
