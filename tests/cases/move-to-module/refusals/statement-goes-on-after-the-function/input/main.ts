import { base } from "./pricing.js"

const handler: any = () => ({ off: true })
let last = handler
function /*|*/total(count: number) {
    return count * 2
}
(globalThis as any).tracker?.start()
if (typeof last !== "function" || total(base) !== 2) throw new Error("wrong")
