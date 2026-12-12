export function run() {
    let low = 0, high = 0
    const describe = function (...parts: unknown[]) { return parts.length }
    /*[*/low = 1
    high = 2/*]*/
    return typeof describe + (low + high)
}

if (run() !== "function3") throw new Error(run())
