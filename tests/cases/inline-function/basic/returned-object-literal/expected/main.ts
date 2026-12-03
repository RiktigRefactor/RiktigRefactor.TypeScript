export {};

let made = 0;
function make(size: number): { size: number } {
    made += 1;
    return { size };
}

function run(): number {
    const size: number = 3;
    made += 1;
    ({ size });
    return made;
}

if (run() !== 1) throw new Error("run");
