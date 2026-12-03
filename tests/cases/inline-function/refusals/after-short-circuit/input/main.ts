export {};

let calls = 0;
function check(ignored: number): boolean {
    calls++;
    return true;
}

function run(enabled: boolean): boolean {
    return enabled && /*|*/check(0);
}

if (run(false) !== false || calls !== 0) throw new Error("run");
