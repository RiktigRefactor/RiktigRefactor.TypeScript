export {};

let hits = 0;
function bump(by: number): void {
    hits += by;
}

function run(): number {
    /*|*/bump(2);
    return hits;
}

if (run() !== 2) throw new Error("run");
