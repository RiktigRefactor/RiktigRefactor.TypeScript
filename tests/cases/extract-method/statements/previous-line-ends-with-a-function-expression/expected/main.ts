export function run() {
    let low = 0, high = 0
    const describe = function (...parts: unknown[]) { return parts.length }
    ;({ low, high } = setBounds(low, high))
    return typeof describe + (low + high)
}

function setBounds(low: number, high: number): { low: number; high: number } {
    low = 1
    high = 2
    return { low, high };
}

if (run() !== "function3") throw new Error(run())
