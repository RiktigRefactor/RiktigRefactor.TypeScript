export function run(value: number, log: number[]) {
    record(value, log);
    (log as number[]).push(9)
    return log.join()
}

function record(value: number, log: number[]): void {
    if (value > 0) { log.push(value) }
}

if (run(1, []) !== "1,9") throw new Error(run(1, []))
