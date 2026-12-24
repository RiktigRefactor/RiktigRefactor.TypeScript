export const log: string[] = [];

function firstEven(values: number[], limit: number): number {
    let seen = 0;
    return ((limit: number, values: number[], seen: number): number => {
        if (limit < 0) throw new Error("limit");
        try {
            for (const value of values) {
                seen++;
                if (value % 2 === 0) return value + seen;
            }
            return -seen;
        } finally {
            log.push(`seen ${seen}`);
        }
    })(limit, values, seen);
}

if (firstEven([1, 4], 1) !== 6) throw new Error("found");
if (firstEven([1, 3], 1) !== -2) throw new Error("not found");
let thrown = false;
try {
    firstEven([], -1);
} catch {
    thrown = true;
}
if (!thrown || log.join() !== "seen 2,seen 2") throw new Error(log.join());
