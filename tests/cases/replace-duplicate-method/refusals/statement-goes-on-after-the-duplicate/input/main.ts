export {}

function twice(count: number) {
    return count * 2
}

const handler: any = () => ({ off: true })
let last = handler
function /*|*/total(count: number) {
    return count * 2
}
(globalThis as any).tracker?.start()
if (typeof last !== "function" || total(1) !== 2) throw new Error("wrong")
