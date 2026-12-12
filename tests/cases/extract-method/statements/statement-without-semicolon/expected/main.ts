function run(trace: string[]) {
    const record = (entry: string) => trace.push(entry)
    let count = 1
    record("first")
    extracted(record, count)
    return trace.join()
}

function extracted(record: (entry: string) => number, count: number): void {
    record(String(count))
}

const result = run([])
if (result !== "first,1") throw new Error(result)

export {};
