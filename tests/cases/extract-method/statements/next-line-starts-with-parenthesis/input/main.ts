export function run(value: number, log: number[]) {
    /*[*/if (value > 0) { log.push(value) }/*]*/
    (log as number[]).push(9)
    return log.join()
}

if (run(1, []) !== "1,9") throw new Error(run(1, []))
