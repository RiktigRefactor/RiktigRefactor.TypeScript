function run(trace: string[]) {
    const record = (entry: string) => trace.push(entry)
    record("first")
    extracted(record)("second")
    return trace.join()
}

function extracted(record: (entry: string) => number): (entry: string) => number {
    return record;
}

const result = run([])
if (result !== "first,second") throw new Error(result)

export {};
