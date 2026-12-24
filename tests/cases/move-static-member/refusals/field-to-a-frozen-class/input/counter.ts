import { Store } from "./store.js";
export class Counter {
    static id = "c";
    static /*|*/count = 0;
}
export function hit() {
    Counter.count++;
    return `${Store.id}${Counter.id}${Counter.count}`;
}
