import { limit } from "./main.js";

function make() {
    const /*|*/early = limit;
    const first = early;
    return () => [first, early];
}

export const read = make();
