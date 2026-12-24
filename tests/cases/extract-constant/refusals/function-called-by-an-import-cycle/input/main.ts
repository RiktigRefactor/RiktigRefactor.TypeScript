import { greeting } from "./other.js";

export function greet() {
    return /*[*/"hello"/*]*/;
}

if (greeting !== "hello") throw new Error(greeting);
