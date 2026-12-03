export {};

let made = 0;
function make(size: number): { size: number } {
    made += 1;
    return { size };
}

function run(): number {
    /*|*/make(3);
    return made;
}

if (run() !== 1) throw new Error("run");
