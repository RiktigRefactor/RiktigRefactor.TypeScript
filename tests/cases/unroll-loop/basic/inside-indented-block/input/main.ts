export {};
const seen: number[] = [];
function run() {
    if (seen.length === 0) {
        /*|*/for (const n of [7, 8]) {
            seen.push(n);
            seen.push(n + 1);
        }
    }
}
run();
if (seen.join() !== "7,8,8,9") throw new Error(seen.join());
