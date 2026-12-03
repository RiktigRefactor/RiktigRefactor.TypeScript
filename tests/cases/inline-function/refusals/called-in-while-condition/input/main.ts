export {};

let remaining = 3;
function more(ignored: number): boolean {
    remaining -= 1;
    return remaining > 0;
}

function run(): number {
    let loops = 0;
    while (/*|*/more(0)) loops++;
    return loops;
}

if (run() !== 2) throw new Error("run");
