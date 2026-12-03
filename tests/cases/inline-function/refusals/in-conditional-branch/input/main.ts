export {};

let calls = 0;
function bumped(base: number): number {
    calls++;
    return base + 1;
}

function run(useIt: boolean): number {
    return useIt ? /*|*/bumped(1) : 0;
}

if (run(false) !== 0 || calls !== 0) throw new Error("run");
