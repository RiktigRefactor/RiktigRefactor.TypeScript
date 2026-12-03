export {};
const seen: number[] = [];
function run() {
    if (seen.length === 0) {
        {
            const n: number = 7;
            seen.push(n);
            seen.push(n + 1);
        }
        {
            const n: number = 8;
            seen.push(n);
            seen.push(n + 1);
        }
    }
}
run();
if (seen.join() !== "7,8,8,9") throw new Error(seen.join());
